<script setup>
import { ref } from "vue";
import { Camera, ImagePlus, Plus } from "lucide-vue-next";
const props = defineProps(["state", "save"]),
  emit = defineEmits(["done"]);
const soup = ref(false),
  mode = ref("dish"),
  name = ref(""),
  preview = ref(""),
  busy = ref(false),
  message = ref(""),
  result = ref(""),
  choices = ref([]),
  rows = ref([{ id: "potato", qty: 100 }]),
  newProduct = ref(""),
  source = ref("");
async function inspect(e) {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  message.value = "";
  result.value = "";
  choices.value = [];
  name.value = "";
  if (file.size > 11 * 1024 * 1024) {
    message.value = "Выберите изображение размером до 11 МБ";
    return;
  }
  if (preview.value) URL.revokeObjectURL(preview.value);
  preview.value = URL.createObjectURL(file);
  busy.value = true;
  try {
    const data = new FormData();
    data.append("kind", mode.value);
    data.append("file", file);
    const r = await $fetch("/api/media", { method: "POST", body: data });
    result.value = r.text;
    source.value = r.source;
    choices.value = r.choices || [];
    if (mode.value === "dish") {
      name.value = r.text.split("\n")[0].slice(0, 90);
      rows.value = [];
    } else {
      const match = Object.entries(props.state.products).find(([, v]) =>
        r.text.toLowerCase().includes(v.toLowerCase()),
      );
      rows.value = [{ id: match?.[0] || "", qty: 100 }];
    }
  } catch {
    message.value =
      "Распознавание недоступно. Можно заполнить карточку вручную.";
  } finally {
    busy.value = false;
  }
}
async function addProduct() {
  if (!newProduct.value.trim()) return;
  const ok = await props.save({ type: "ingredient", name: newProduct.value });
  if (ok) {
    newProduct.value = "";
  }
}
async function confirm() {
  if (busy.value) return;
  const ingredients = {};
  for (const r of rows.value) {
    if (!r.id || !Number.isInteger(r.qty) || r.qty <= 0) {
      message.value = "Укажите продукт и количество в граммах.";
      return;
    }
    ingredients[r.id] = (ingredients[r.id] || 0) + r.qty;
  }
  const a =
    mode.value === "dish"
      ? { type: "recipe", name: name.value, ingredients, soup: soup.value }
      : { type: "buy", id: rows.value[0]?.id, qty: rows.value[0]?.qty };
  if (await props.save(a)) emit("done", mode.value);
}
onBeforeUnmount(() => {
  if (preview.value) URL.revokeObjectURL(preview.value);
});
</script>
<template>
  <section class="panel">
    <h2>Внести по фото</h2>
    <label
      >Что на снимке<select
        v-model="mode"
        :disabled="busy"
        @change="
          result = '';
          name = '';
          choices = [];
          rows = [{ id: '', qty: 100 }];
        "
      >
        <option value="dish">Готовое блюдо</option>
        <option value="product">Упаковка продукта</option>
      </select></label
    >
    <div class="actions">
      <label class="file"
        ><Camera :size="18" /> Снять<input
          type="file"
          accept="image/*"
          capture="environment"
          :disabled="busy"
          @change="inspect" /></label
      ><label class="file"
        ><ImagePlus :size="18" /> Из галереи<input
          type="file"
          accept="image/*"
          :disabled="busy"
          @change="inspect"
      /></label>
    </div>
    <img v-if="preview" :src="preview" class="preview" alt="Выбранный снимок" />
    <p v-if="busy" role="status">Распознаём…</p>
    <p v-if="result" class="hint">{{ source }} · {{ result }}</p>
    <p v-if="message" role="status">{{ message }}</p>
    <template v-if="mode === 'dish'"
      ><label
        >Название блюда<input
          v-model="name"
          maxlength="90"
          placeholder="Например, домашние отбивные"
      /></label>
      <div class="actions">
        <button v-for="c in choices" :key="c" @click="name = c">{{ c }}</button>
      </div>
      <label><input type="checkbox" v-model="soup" /> Это суп</label>
      <h3>Ингредиенты на порцию</h3>
      <p class="muted">
        Проверьте состав и вес для расчёта покупок и ограничений.
      </p></template
    >
    <div v-for="(r, i) in rows" :key="i" class="fields">
      <select v-model="r.id" aria-label="Продукт">
        <option value="">Продукт</option>
        <option v-for="(p, k) in state.products" :value="k">
          {{ p }}
        </option></select
      ><label
        >Граммы<input type="number" min="1" v-model.number="r.qty" /></label
      ><button
        v-if="mode === 'dish'"
        @click="rows.splice(i, 1)"
        aria-label="Убрать ингредиент"
      >
        ×
      </button>
    </div>
    <button v-if="mode === 'dish'" @click="rows.push({ id: '', qty: 100 })">
      <Plus :size="16" /> Ингредиент
    </button>
    <details>
      <summary>Новый продукт</summary>
      <label>Название<input v-model="newProduct" maxlength="60" /></label
      ><button @click="addProduct">Добавить в справочник</button>
    </details>
    <button
      class="primary wide"
      :disabled="busy || !rows.length || (mode === 'dish' && !name.trim())"
      @click="confirm"
    >
      {{ mode === "dish" ? "Сохранить блюдо" : "Добавить в запасы" }}
    </button>
  </section>
</template>
