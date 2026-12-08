<script setup>
import { useMediaQuery } from "@vueuse/core";
import { needs, shopping, isSoup } from "../shared/menu";

const doc = ref(),
  tab = ref("Меню"),
  day = ref(0),
  panel = ref(""),
  selected = ref(""),
  busy = ref(false),
  error = ref("");
const toast = useToast();
const mobile = useMediaQuery("(max-width: 700px)");
const s = computed(() => doc.value?.data),
  list = computed(() => shopping(s.value)),
  planned = computed(() => needs(s.value));
const nav = [
  { label: "Меню", value: "Меню", icon: "i-bx24-outline-calendar" },
  { label: "Покупки", value: "Покупки", icon: "i-bx24-outline-shopping-cart" },
  { label: "Запасы", value: "Запасы", icon: "i-bx24-outline-box" },
  { label: "Чат", value: "Чат", icon: "i-bx24-outline-chats" },
];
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
const mealIcons = [
  "i-bx24-outline-sun",
  "i-bx24-outline-clock",
  "i-bx24-outline-moon",
  "i-bx24-outline-box-with-lid",
];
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
async function save(action) {
  if (busy.value) return false;
  busy.value = true;
  error.value = "";
  try {
    doc.value = await $fetch("/api/menu", {
      method: "POST",
      body: { rev: doc.value.rev, action },
    });
    toast.add({ title: "Сохранено", duration: 1800 });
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
    await $fetch("/access/logout", { method: "POST" });
  } catch (e) {
    if (e.statusCode !== 401) {
      error.value = "Не удалось выйти. Повторите попытку.";
      return;
    }
  }
  sessionStorage.removeItem("family-chat");
  window.location.replace("/login");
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

const days = computed(() =>
  [0, 1].map((value) => ({
    value,
    label:
      "День " +
      (value + 1) +
      " · " +
      date(value, { day: "numeric", month: "short" }),
  })),
);
const recipes = computed(() =>
  Object.entries(s.value.recipes).map(([value, [label]]) => ({ value, label })),
);
const sides = computed(() =>
  recipes.value.filter(
    (item) => !["chop", "pasta", "soup"].includes(item.value),
  ),
);
const boxOptions = computed(() =>
  recipes.value.filter((item) => !isSoup(s.value, item.value)),
);
const products = computed(() =>
  Object.entries(s.value.products).map(([value, label]) => ({ value, label })),
);
const panelTitles = {
  photo: "Внести по фото",
  box: "Ссобойка мужу",
  party: "Новогодний стол",
  away: "Родители уехали",
  profiles: "Семья и питание",
};
const panelTitle = computed(() => {
  if (panel.value === "portion") return s.value.recipes[selected.value][0];
  if (["stock", "buy"].includes(panel.value))
    return s.value.products[selected.value];
  if (["dinner", "breakfast"].includes(panel.value))
    return (
      (panel.value === "dinner" ? "Ужин" : "Завтрак") +
      " · день " +
      (day.value + 1)
    );
  return panelTitles[panel.value] || "";
});
</script>
<template>
  <header class="topbar">
    <div class="frame toolbar">
      <strong class="brand"
        ><B24Icon name="i-bx24-outline-home" />Семейный стол</strong
      ><B24Button
        label="Семья · 4"
        rounded
        :disabled="!s"
        @click="open('profiles')"
      />
    </div>
  </header>
  <main class="frame page" v-if="s">
    <div class="toolbar">
      <h1>{{ titles[tab] }}</h1>
      <B24Button
        icon="i-bx24-outline-camera"
        label="По фото"
        @click="open('photo')"
      />
    </div>
    <B24Alert
      v-if="error && !panel"
      color="air-primary-alert"
      :description="error"
      role="alert"
    />
    <template v-if="tab === 'Меню'">
      <B24Tabs
        v-model="day"
        :items="days"
        :content="false"
        class="day-tabs"
        aria-label="День меню"
      />
      <div class="layout">
        <section class="stack">
          <B24Card v-if="s.away" title="Готовая еда дома">
            <p v-if="!sumReady">Добавьте готовые порции в «Запасах».</p>
            <template v-for="(_, k) in s.cooked" :key="k"
              ><div v-if="ready(k) > 0" class="row">
                <div>
                  <strong>{{ s.recipes[k][0] }}</strong
                  ><small
                    >{{ ready(k) }} порц. ·
                    {{ s.notes[k] || "Инструкции пока не добавлены" }}</small
                  >
                </div>
                <B24Button
                  label="Съели порцию"
                  :disabled="busy"
                  @click="save({ type: 'eat', id: k })"
                /></div
            ></template>
          </B24Card>
          <B24Card class="meals" :b24ui="{ body: 'p-0!' }"
            ><div class="cover">
              <img src="/images/lunch.jpg" alt="Овощной суп" />
              <div>
                <small>Обед на два дня</small>
                <h2>Овощной суп</h2>
              </div>
            </div>
            <div v-for="(ids, i) in mealIds" :key="i" class="meal">
              <B24Icon :name="mealIcons[i]" class="meal-symbol" />
              <div>
                <small
                  >{{ mealNames[i] }} ·
                  {{
                    ["4 человека", "3 дома", "4 человека", "мужу на работу"][i]
                  }}</small
                >
                <B24Button
                  color="air-tertiary-no-accent"
                  class="meal-link"
                  :label="mealTitle(i, ids)"
                  trailing-icon="i-bx24-outline-chevron-right-m"
                  @click="openMeal(i)"
                />
                <small v-if="i === 1">{{
                  day ? "Из вчерашней готовки" : "Одна готовка на 6 порций"
                }}</small><small v-if="i === 2 && day"
                  >Отбивные из первой готовки</small
                >
                <B24Alert
                  v-if="conflict(ids, i)"
                  :description="'Ограничение: ' + conflict(ids, i)"
                />
              </div>
            </div>
          </B24Card>
        </section>
        <aside class="stack">
          <B24Card title="Что купить"
            ><p v-if="!Object.keys(list).length">Все продукты уже дома</p>
            <div
              class="row"
              v-for="[k, v] in Object.entries(list).slice(0, 3)"
              :key="k"
            >
              {{ s.products[k] }}<strong>{{ format(v) }}</strong>
            </div>
            <B24Button
              block
              color="air-primary"
              label="Список покупок"
              icon="i-bx24-outline-shopping-cart"
              @click="go('Покупки')"
          /></B24Card>
          <B24Card title="Режимы"
            ><div class="stack">
              <B24Button
                icon="i-bx24-outline-home"
                :label="'Родители уехали' + (s.away ? ' · Вкл.' : '')"
                @click="open('away')"
              /><B24Button
                icon="i-bx24-outline-gift"
                :label="'Новый год' + (s.party ? ' · Вкл.' : '')"
                @click="open('party')"
              /></div
          ></B24Card>
        </aside>
      </div>
    </template>
    <B24Card v-if="tab === 'Покупки'" title="Купить к меню"
      ><p>
        С учётом домашних запасов{{ s.party ? " и новогоднего стола" : "" }}.
      </p>
      <div class="row" v-for="(v, k) in list" :key="k">
        <div>
          <strong>{{ s.products[k] }}</strong
          ><small>{{ format(v) }}</small>
        </div>
        <B24Button label="Куплено" @click="open('buy', k)" />
      </div>
      <p v-if="!Object.keys(list).length">Всё есть дома.</p>
    </B24Card>
    <template v-if="tab === 'Запасы'"
      ><B24Card title="Готовые блюда"
        ><div class="row" v-for="(r, id) in s.recipes" :key="id">
          <div>
            <strong>{{ r[0] }}</strong
            ><small
              >Готово {{ ready(id) }} порц. · По плану
              {{ planned[id] || 0 }}</small
            >
          </div>
          <B24Button label="Учесть" @click="open('portion', id)" /></div
      ></B24Card>
      <B24Card title="Продукты дома"
        ><div class="row" v-for="(p, k) in s.products" :key="k">
          <strong>{{ p }}</strong
          ><B24Button
            :label="format(s.stock[k] || 0)"
            @click="open('stock', k)"
          /></div
      ></B24Card>
    </template>
    <AssistantChat v-if="tab === 'Чат'" @photo="open('photo')" />
  </main>
  <main v-else class="frame page">
    <p role="status">{{ error || "Открываем семейное меню…" }}</p>
    <B24Button v-if="error" label="Повторить" @click="load" />
  </main>
  <nav class="bottom-nav" aria-label="Разделы">
    <B24Tabs
      :model-value="tab"
      :items="nav"
      :content="false"
      @update:model-value="go"
      :b24ui="{ list: 'w-full', trigger: 'flex-1 flex-col! gap-1! min-h-14' }"
    />
  </nav>
  <B24Slideover
    :inset="mobile"
    v-if="s"
    :open="!!panel"
    @update:open="
      (v) => {
        if (!v) panel = '';
      }
    "
    :side="mobile ? 'bottom' : 'right'"
    :title="panelTitle"
    :b24ui="{ content: 'editor-sheet', body: 'editor-body' }"
  >
    <template #body
      ><div class="stack">
        <B24Alert
          v-if="error"
          role="alert"
          :description="error"
          color="air-primary-alert"
        />
        <PhotoDish
          v-if="panel === 'photo'"
          :state="s"
          :save="save"
          @done="go('Запасы')"
        />
        <template v-if="panel === 'buy' || panel === 'stock'">
          <B24FormField
            :label="panel === 'buy' ? 'Сколько купили, г' : 'Остаток дома, г'"
            ><B24Input
              v-model.number="quantity"
              type="number"
              inputmode="numeric"
              min="0"
          /></B24FormField>
          <B24Button
            color="air-primary"
            label="Сохранить"
            :disabled="busy"
            @click="done({ type: panel, id: selected, qty: quantity })"
          />
        </template>
        <template v-if="panel === 'box'">
          <p>Выберите блюда на работу. Каждое добавит одну порцию.</p>
          <B24CheckboxGroup
            variant="list"
            orientation="vertical"
            v-model="box"
            :items="boxOptions"
            aria-label="Блюда для ссобойки"
          />
          <B24Button
            color="air-primary"
            label="Готово"
            :disabled="busy"
            @click="done({ type: 'box', day, ids: box })"
          />
        </template>
        <template v-if="panel === 'party'">
          <B24Switch
            label="Включить праздничный план"
            :model-value="s.party"
            :disabled="busy"
            @update:model-value="(value) => save({ type: 'party', value })"
          />
          <B24FormField label="Гостей"
            ><B24Input
              type="number"
              inputmode="numeric"
              min="1"
              max="40"
              :model-value="s.guests"
              @change="
                save({ type: 'guests', qty: Number($event.target.value) })
              "
          /></B24FormField>
          <B24CheckboxGroup
            variant="list"
            orientation="vertical"
            :model-value="s.festive"
            :items="recipes"
            aria-label="Праздничные блюда"
            :disabled="busy"
            @update:model-value="(ids) => save({ type: 'festive', ids })"
          />
          <B24Button color="air-primary" label="Готово" @click="panel = ''" />
        </template>
        <template v-if="panel === 'dinner'"
          ><B24Button
            label="Учесть отбивные"
            @click="open('portion', 'chop')"
          />
          <p v-if="!day">Гарнир — макароны</p>
          <B24FormField v-else label="Гарнир"
            ><B24Select
              :model-value="s.side"
              :items="sides"
              @update:model-value="(id) => done({ type: 'side', day, id })"
          /></B24FormField>
        </template>
        <B24FormField v-if="panel === 'breakfast'" label="Блюдо"
          ><B24Select
            :model-value="s.breakfasts[day] || 'none'"
            :items="[{ value: 'none', label: 'Не выбрано' }, ...recipes]"
            @update:model-value="
              (id) =>
                done({ type: 'breakfast', day, id: id === 'none' ? '' : id })
            "
        /></B24FormField>
        <template v-if="panel === 'portion'"
          ><p>Осталось {{ ready(selected) }} порц.</p>
          <B24FormField label="Количество порций"
            ><B24Input
              v-model.number="quantity"
              type="number"
              inputmode="numeric"
              min="1"
              max="200"
          /></B24FormField>
          <B24Button
            label="Уже готово"
            @click="done({ type: 'prepared', id: selected, qty: quantity })"
          /><B24Button
            color="air-primary"
            label="Приготовить из запасов"
            @click="done({ type: 'cook', id: selected, qty: quantity })"
          />
          <B24Button
            v-if="ready(selected) > 0"
            label="Съели порцию"
            @click="done({ type: 'eat', id: selected })"
          />
          <B24FormField label="Где лежит и как разогреть"
            ><B24Textarea
              v-model="note"
              maxlength="400"
              placeholder="Например, в синем контейнере" /></B24FormField
          ><B24Button
            label="Сохранить инструкцию"
            @click="done({ type: 'note', id: selected, text: note })"
          />
        </template>
        <template v-if="panel === 'away'"
          ><p>
            На первом экране будут готовые порции и ваши инструкции. Готовые
            блюда можно внести в запасах.
          </p>
          <B24Button
            color="air-primary"
            :label="s.away ? 'Выключить' : 'Включить режим'"
            @click="done({ type: 'away', value: !s.away })"
        /></template>
        <template v-if="panel === 'profiles'">
          <B24FormField label="Член семьи"
            ><B24Select
              :model-value="profile"
              :items="s.family.map((p, i) => ({ value: i, label: p.name }))"
              @update:model-value="editProfile"
          /></B24FormField>
          <B24FormField label="Имя"
            ><B24Input v-model="profileName" maxlength="40"
          /></B24FormField>
          <B24FormField label="Возраст, лет"
            ><B24Input
              v-model.number="profileAge"
              type="number"
              inputmode="numeric"
              min="0"
              max="125"
          /></B24FormField>
          <B24CheckboxGroup
            variant="list"
            orientation="vertical"
            v-model="avoid"
            legend="Исключить продукты"
            :items="products"
          />
          <B24Button
            color="air-primary"
            label="Сохранить"
            @click="
              done({
                type: 'profile',
                index: profile,
                name: profileName,
                age: profileAge === '' ? null : profileAge,
                avoid,
              })
            "
          />
          <B24Button label="Выйти из меню" @click="logout" />
        </template></div></template
  ></B24Slideover>
</template>
