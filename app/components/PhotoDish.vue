<script setup>
import { ref } from "vue";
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
  <div class="stack">
    <B24FormField label="Что на снимке"
      ><B24Select
        v-model="mode"
        :disabled="busy"
        :items="[
          { value: 'dish', label: 'Готовое блюдо' },
          { value: 'product', label: 'Упаковка продукта' },
        ]"
        @update:model-value="
          result = '';
          name = '';
          choices = [];
          rows = [{ id: '', qty: 100 }];
        "
    /></B24FormField>
    <div class="actions">
      <B24Button
        icon="i-bx24-outline-camera"
        label="Снять"
        :disabled="busy"
        @click="$refs.camera.click()"
      /><B24Button
        icon="i-bx24-outline-image"
        label="Из галереи"
        :disabled="busy"
        @click="$refs.gallery.click()"
      />
    </div>
    <input
      ref="camera"
      type="file"
      hidden
      accept="image/*"
      capture="environment"
      @change="inspect"
    /><input
      ref="gallery"
      type="file"
      hidden
      accept="image/*"
      @change="inspect"
    />
    <img v-if="preview" :src="preview" class="preview" alt="Выбранный снимок" />
    <p v-if="busy" role="status">Распознаём…</p>
    <B24Alert v-if="result" :title="source" :description="result" />
    <p v-if="message" role="status">{{ message }}</p>
    <template v-if="mode === 'dish'"
      ><B24FormField label="Название блюда"
        ><B24Input
          v-model="name"
          maxlength="90"
          placeholder="Например, домашние отбивные"
      /></B24FormField>
      <div v-if="choices.length" class="actions">
        <B24Button v-for="c in choices" :key="c" :label="c" @click="name = c" />
      </div>
      <B24Checkbox variant="list" v-model="soup" label="Это суп" />
      <h3>Ингредиенты на порцию</h3>
      <p>Проверьте состав и вес для расчёта покупок и ограничений.</p></template
    >
    <div v-for="(r, i) in rows" :key="i" class="ingredients">
      <B24FormField label="Продукт"
        ><B24Select
          v-model="r.id"
          placeholder="Выберите"
          :items="
            Object.entries(state.products).map(([value, label]) => ({
              value,
              label,
            }))
          "
      /></B24FormField>
      <B24FormField label="Граммы"
        ><B24Input
          v-model.number="r.qty"
          type="number"
          inputmode="numeric"
          min="1"
      /></B24FormField>
      <B24Button
        v-if="mode === 'dish'"
        label="Убрать"
        @click="rows.splice(i, 1)"
      />
    </div>
    <B24Button
      v-if="mode === 'dish'"
      icon="i-bx24-outline-plus-m"
      label="Ингредиент"
      @click="rows.push({ id: '', qty: 100 })"
    />
    <B24Accordion :items="[{ label: 'Новый продукт' }]"
      ><template #body
        ><div class="stack">
          <B24FormField label="Название"
            ><B24Input v-model="newProduct" maxlength="60" /></B24FormField
          ><B24Button
            label="Добавить в справочник"
            @click="addProduct"
          /></div></template
    ></B24Accordion>
    <B24Button
      color="air-primary"
      :disabled="busy || !rows.length || (mode === 'dish' && !name.trim())"
      :label="mode === 'dish' ? 'Сохранить блюдо' : 'Добавить в запасы'"
      @click="confirm"
    />
  </div>
</template>
