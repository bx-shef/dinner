<script setup>
import {
  BookOpen,
  ShoppingBasket,
  Boxes,
  MessageCircle,
  UtensilsCrossed,
  Camera,
  ChevronRight,
  CalendarDays,
  Sunrise,
  Sun,
  Moon,
  BriefcaseBusiness,
  Settings2,
  Check,
  Plus,
  Refrigerator,
  PartyPopper,
  House,
} from "lucide-vue-next";
import { needs, shopping, isSoup } from "../shared/menu";

const doc = ref(),
  tab = ref("Меню"),
  day = ref(0),
  panel = ref(""),
  selected = ref(""),
  busy = ref(false),
  error = ref(""),
  toast = ref("");
let toastTimer;
const s = computed(() => doc.value?.data),
  list = computed(() => shopping(s.value)),
  planned = computed(() => needs(s.value));
const nav = [
  ["Меню", BookOpen],
  ["Покупки", ShoppingBasket],
  ["Запасы", Boxes],
  ["Чат", MessageCircle],
];
const subtitles = {
  Меню: "Домашнее расписание",
  Покупки: "На два дня",
  Запасы: "На вашей кухне",
  Чат: "Семейная кухня",
};
const titles = {
  Меню: "Наше меню",
  Покупки: "Список покупок",
  Запасы: "Наши запасы",
  Чат: "Кухонный чат",
};
const quantity = ref(1),
  note = ref(""),
  box = ref([]),
  profile = ref(0),
  profileName = ref(""),
  profileAge = ref(""),
  avoid = ref([]);
const mealIcons = [Sunrise, Sun, Moon, BriefcaseBusiness];
const mealNames = ["Завтрак", "Обед", "Ужин", "Ссобойка"];
const mealIds = computed(() => [
  s.value.breakfasts[day.value] ? [s.value.breakfasts[day.value]] : [],
  ["soup"],
  ["chop", day.value ? s.value.side : "pasta"],
  s.value.boxes[day.value],
]);
const sumReady = computed(() =>
  Object.keys(s.value.cooked).reduce((sum, k) => sum + ready(k), 0),
);
const ready = (k) => (s.value.cooked[k] || 0) - (s.value.eaten[k] || 0);
const format = (v) =>
  v >= 1000 ? (v / 1000).toLocaleString("ru-RU") + " кг" : v + " г";
function date(d, options) {
  const t = new Date(s.value.startDate + "T12:00:00");
  t.setDate(t.getDate() + d);
  return t.toLocaleDateString("ru-RU", options);
}
async function load() {
  try {
    doc.value = await $fetch("/api/menu");
    error.value = "";
  } catch (e) {
    if (e.statusCode === 401) return window.location.replace("/login");
    error.value = "Не удалось загрузить меню.";
  }
}
onMounted(load);
function tell(text) {
  toast.value = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = ""), 2700);
}
async function save(action) {
  if (busy.value) return false;
  busy.value = true;
  error.value = "";
  try {
    doc.value = await $fetch("/api/menu", {
      method: "POST",
      body: { rev: doc.value.rev, action },
    });
    tell("Сохранено");
    return true;
  } catch (e) {
    if (e.status === 409 || e.statusCode === 409) {
      await load();
      error.value =
        "Меню изменилось на другом устройстве. Проверьте данные и повторите.";
    } else
      error.value =
        e.data?.data?.message || "Не удалось сохранить. Попробуйте ещё раз.";
    return false;
  } finally {
    busy.value = false;
  }
}
function open(which, id = "") {
  error.value = "";
  selected.value = id;
  panel.value = which;
  quantity.value = 1;
  if (which === "portion") {
    quantity.value = Math.max(
      1,
      (planned.value[id] || 1) - (s.value.cooked[id] || 0),
    );
    note.value = s.value.notes[id] || "";
  }
  if (which === "box") box.value = [...s.value.boxes[day.value]];
  if (which === "stock") quantity.value = s.value.stock[id] || 0;
  if (which === "buy") quantity.value = list.value[id] || 0;
  if (which === "profiles") editProfile(0);
}
async function logout() {
  try {
    await $fetch('/access/logout',{method:'POST'})
  } catch(e) {
    if (e.statusCode !== 401) { error.value='Не удалось выйти. Повторите попытку.'; return }
  }
  sessionStorage.removeItem('family-chat')
  window.location.replace('/login')
}
function editProfile(i) {
  profile.value = i;
  profileAge.value = s.value.family[i].age ?? "";
  profileName.value = s.value.family[i].name;
  avoid.value = [...s.value.family[i].avoid];
}
async function done(a) {
  if (await save(a)) panel.value = "";
}
function go(t) {
  tab.value = t;
  panel.value = "";
  error.value = "";
  window.scrollTo(0, 0);
}
function conflict(ids, i) {
  const people =
    i === 3
      ? [s.value.family[0]]
      : i === 1
        ? s.value.family.slice(1)
        : s.value.family;
  return people
    .flatMap((p) =>
      p.avoid
        .filter((k) =>
          ids.some((id) => Object.hasOwn(s.value.recipes[id][1], k)),
        )
        .map((k) => p.name + " · " + s.value.products[k]),
    )
    .join(", ");
}
function mealTitle(i, ids) {
  if (i === 0 && !ids.length) return "Добавить завтрак";
  if (i === 3 && !ids.length) return "Собрать ссобойку";
  return ids.map((id) => s.value.recipes[id][0]).join(" + ");
}
function openMeal(i) {
  if (i === 0) open("breakfast");
  if (i === 1) open("portion", "soup");
  if (i === 2) open("dinner");
  if (i === 3) open("box");
}
</script>
<template>
  <header>
    <div class="bar">
      <span class="brand"
        ><i><UtensilsCrossed :size="20" /></i> Семейный стол</span
      ><button class="family" @click="s && open('profiles')">
        <span class="avatar">С</span> Семья · 4 <ChevronRight :size="14" />
      </button>
    </div>
  </header>
  <main v-if="s">
    <div class="heading">
      <div>
        <span class="eyebrow">{{ subtitles[tab] }}</span>
        <h1>{{ titles[tab] }}</h1>
      </div>
      <button class="photo" @click="open('photo')">
        <Camera :size="18" /> По фото
      </button>
    </div>
    <p v-if="error && !panel" role="alert" class="alert">{{ error }}</p>
    <template v-if="tab === 'Меню'"
      ><div class="days">
        <button
          v-for="d in [0, 1]"
          :class="{ active: day === d }"
          @click="day = d"
        >
          <CalendarDays :size="16" /> День {{ d + 1 }}
          <span>{{ date(d, { day: "numeric", month: "short" }) }}</span>
        </button>
      </div>
      <div class="layout">
        <section>
          <div v-if="s.away" class="panel">
            <h2>Готовая еда дома</h2>
            <p v-if="!sumReady">Добавьте готовые порции в «Запасах».</p>
            <div class="row" v-for="(n, k) in s.cooked" v-show="ready(k) > 0">
              <span
                ><b>{{ s.recipes[k][0] }}</b
                ><small
                  >{{ ready(k) }} порц. ·
                  {{ s.notes[k] || "Инструкции пока не добавлены" }}</small
                ></span
              ><button @click="save({ type: 'eat', id: k })" :disabled="busy">
                Съели порцию
              </button>
            </div>
          </div>
          <div class="menu-card">
            <div class="cover">
              <img src="/images/lunch.jpg" alt="Домашний овощной суп" />
              <div class="cover-title">
                <span>Обед на два дня</span><strong>Овощной суп</strong>
              </div>
            </div>
            <div class="meal" v-for="(ids, i) in mealIds" :key="i">
              <div class="meal-icon">
                <component :is="mealIcons[i]" :size="20" />
              </div>
              <div class="meal-body">
                <small
                  >{{ mealNames[i] }}
                  <span
                    >·
                    {{
                      ["4 человека", "3 дома", "4 человека", "мужу на работу"][
                        i
                      ]
                    }}</span
                  ></small
                ><button @click="openMeal(i)">
                  {{ mealTitle(i, ids) }} <ChevronRight :size="15" />
                </button>
                <p v-if="i === 1">
                  {{
                    day ? "Из вчерашней готовки" : "Одна готовка на 6 порций"
                  }}
                </p>
                <p v-if="i === 2 && day">Отбивные из первой готовки</p>
                <p v-if="conflict(ids, i)" class="warn">
                  Ограничение: {{ conflict(ids, i) }}
                </p>
              </div>
            </div>
          </div>
        </section>
        <aside>
          <div class="summary">
            <div class="mini">
              <ShoppingBasket :size="22" /><span>На два дня</span>
            </div>
            <h2>Что купить</h2>
            <p v-if="!Object.keys(list).length">Все продукты уже дома</p>
            <div
              class="line"
              v-for="[k, v] in Object.entries(list).slice(0, 3)"
            >
              <span>{{ s.products[k] }}</span
              ><b>{{ format(v) }}</b>
            </div>
            <button class="primary wide" @click="go('Покупки')">
              Список покупок <ChevronRight :size="16" />
            </button>
          </div>
          <div class="panel modes">
            <h3>Режимы</h3>
            <button @click="open('away')">
              <House /> Родители уехали
              <small>{{ s.away ? "Вкл." : "" }}</small><ChevronRight /></button
            ><button @click="open('party')">
              <PartyPopper /> Новый год
              <small>{{ s.party ? "Вкл." : "" }}</small><ChevronRight />
            </button>
          </div>
        </aside></div
    ></template>
    <section v-if="tab === 'Покупки'" class="panel">
      <h2>Купить к меню</h2>
      <p class="muted">
        С учётом домашних запасов{{ s.party ? " и новогоднего стола" : "" }}.
      </p>
      <div v-for="(v, k) in list" class="row">
        <span
          ><b>{{ s.products[k] }}</b
          ><small>{{ format(v) }}</small></span
        ><button @click="open('buy', k)"><Check :size="16" /> Куплено</button>
      </div>
      <p v-if="!Object.keys(list).length">Всё есть дома.</p>
    </section>
    <template v-if="tab === 'Запасы'"
      ><section class="panel">
        <h2>Готовые блюда</h2>
        <div class="row" v-for="[id, r] in Object.entries(s.recipes)">
          <span
            ><b>{{ r[0] }}</b
            ><small
              >Готово {{ ready(id) }} порц. · По плану
              {{ planned[id] || 0 }}</small
            ></span
          ><button @click="open('portion', id)">Учесть</button>
        </div>
      </section>
      <section class="panel">
        <h2>Продукты дома</h2>
        <div class="row" v-for="(p, k) in s.products">
          <b>{{ p }}</b
          ><button @click="open('stock', k)">
            {{ format(s.stock[k] || 0) }} <Settings2 :size="14" />
          </button>
        </div></section
    ></template>
    <AssistantChat v-if="tab === 'Чат'" @photo="open('photo')" />
  </main>
  <main v-else>
    <p>{{ error || "Открываем семейное меню…" }}</p>
    <button v-if="error" @click="load">Повторить</button>
  </main>
  <nav>
    <div>
      <button
        v-for="[name, icon] in nav"
        :class="{ chosen: tab === name }"
        @click="go(name)"
      >
        <component :is="icon" :size="20" />{{ name }}
      </button>
    </div>
  </nav>
  <div v-if="panel && s" class="scrim" @click.self="panel = ''">
    <section
      class="sheet"
      role="dialog"
      aria-modal="true"
      aria-label="Настройки меню"
      @keydown.esc="panel = ''"
    >
      <button class="close" @click="panel = ''" aria-label="Закрыть">×</button>
      <p v-if="error" class="alert" role="alert">{{ error }}</p>
      <PhotoDish
        v-if="panel === 'photo'"
        :state="s"
        :save="save"
        @done="go('Запасы')"
      />
      <template v-if="panel === 'buy' || panel === 'stock'"
        ><h2>{{ s.products[selected] }}</h2>
        <label
          >{{ panel === "buy" ? "Сколько купили, г" : "Остаток дома, г"
          }}<input type="number" min="0" v-model.number="quantity" /></label
        ><button
          class="primary"
          @click="done({ type: panel, id: selected, qty: quantity })"
        >
          Сохранить
        </button></template
      >
      <template v-if="panel === 'box' || panel === 'party'"
        ><h2>{{ panel === "box" ? "Ссобойка мужу" : "Новогодний стол" }}</h2>
        <p>
          {{
            panel === "box"
              ? "Выберите блюда на работу. Каждое добавит одну порцию."
              : "Выберите блюда и число гостей для общего списка покупок."
          }}
        </p>
        <template v-if="panel === 'party'"
          ><label
            ><input
              type="checkbox"
              :checked="s.party"
              @change="save({ type: 'party', value: $event.target.checked })"
            />
            Включить праздничный план</label
          ><label
            >Гостей<input
              min="1"
              max="40"
              type="number"
              :value="s.guests"
              @change="
                save({ type: 'guests', qty: Number($event.target.value) })
              " /></label></template
        ><label
          v-for="(r, k) in s.recipes"
          v-show="panel === 'party' || !isSoup(s, k)"
          class="tick"
          ><input
            v-if="panel === 'box'"
            v-model="box"
            type="checkbox"
            :value="k"
          /><input
            v-else
            type="checkbox"
            :checked="s.festive.includes(k)"
            @change="
              save({
                type: 'festive',
                ids: $event.target.checked
                  ? [...s.festive, k]
                  : s.festive.filter((id) => id !== k),
              })
            "
          />{{ r[0] }}</label
        ><button
          class="primary"
          @click="
            panel === 'box'
              ? done({ type: 'box', day, ids: box })
              : (panel = '')
          "
        >
          Готово
        </button></template
      >
      <template v-if="panel === 'dinner' || panel === 'breakfast'"
        ><h2>
          {{ panel === "dinner" ? "Ужин" : "Завтрак" }} · день {{ day + 1 }}
        </h2>
        <template v-if="panel === 'dinner'"
          ><button @click="open('portion', 'chop')">
            Учесть отбивные <ChevronRight :size="16" />
          </button>
          <p v-if="!day">Гарнир — макароны</p></template
        ><label v-if="panel === 'breakfast' || day">
          {{ panel === "breakfast" ? "Блюдо" : "Гарнир"
          }}<select
            :value="panel === 'breakfast' ? s.breakfasts[day] : s.side"
            @change="
              done({
                type: panel === 'breakfast' ? 'breakfast' : 'side',
                day,
                id: $event.target.value,
              })
            "
          >
            <option v-if="panel === 'breakfast'" value="">Не выбрано</option>
            <option
              v-for="(r, k) in s.recipes"
              v-show="
                panel === 'breakfast' || !['chop', 'pasta', 'soup'].includes(k)
              "
              :value="k"
            >
              {{ r[0] }}
            </option>
          </select></label
        ></template
      >
      <template v-if="panel === 'portion'"
        ><h2>{{ s.recipes[selected][0] }}</h2>
        <p>Осталось {{ ready(selected) }} порц.</p>
        <label
          >Количество порций<input
            type="number"
            v-model.number="quantity"
            min="1"
            max="200"
        /></label>
        <div class="actions">
          <button
            @click="done({ type: 'prepared', id: selected, qty: quantity })"
          >
            Уже готово</button
          ><button
            class="primary"
            @click="done({ type: 'cook', id: selected, qty: quantity })"
          >
            Приготовить из запасов
          </button>
        </div>
        <button
          v-if="ready(selected) > 0"
          @click="done({ type: 'eat', id: selected })"
        >
          Съели порцию</button
        ><label
          >Где лежит и как разогреть<textarea
            v-model="note"
            maxlength="400"
            placeholder="Например, в синем контейнере"
          /></label
        ><button @click="done({ type: 'note', id: selected, text: note })">
          Сохранить инструкцию
        </button></template
      >
      <template v-if="panel === 'away'"
        ><h2>Родители уехали</h2>
        <p>
          На первом экране будут готовые порции и ваши инструкции. Готовые блюда
          можно внести в запасах.
        </p>
        <button class="primary" @click="done({ type: 'away', value: !s.away })">
          {{ s.away ? "Выключить" : "Включить режим" }}
        </button></template
      >
      <template v-if="panel === 'profiles'"
        ><h2>Семья и питание</h2><button @click="logout">Выйти из меню</button>
        <select
          aria-label="Член семьи"
          :value="profile"
          @change="editProfile(Number($event.target.value))"
        >
          <option v-for="(p, i) in s.family" :value="i">
            {{ p.name }}
          </option></select
        ><label>Имя<input v-model="profileName" maxlength="40" /></label>
        <label>Возраст, лет<input v-model.number="profileAge" type="number" min="0" max="125" step="1" /></label>
        <h3>Исключить продукты</h3>
        <label v-for="(p, k) in s.products" class="tick"
          ><input v-model="avoid" type="checkbox" :value="k" />{{ p }}</label
        ><button
          class="primary"
          @click="
            done({ type: 'profile', index: profile, name: profileName, age: profileAge === '' ? null : profileAge, avoid })
          "
        >
          Сохранить
        </button></template
      >
    </section>
  </div>
  <div v-if="toast" class="toast" role="status">{{ toast }}</div>
</template>
