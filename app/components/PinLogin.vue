<script setup>
import { LockKeyhole } from "lucide-vue-next";
const digits = ref([]);
const busy = ref(false);
const message = ref("");
const fields = ref();
async function enter() {
  if (busy.value || digits.value.length !== 4) return;
  busy.value = true;
  try {
    await $fetch("/access/login", {
      method: "POST",
      body: { pin: digits.value.join("") },
    });
    window.location.replace("/");
  } catch (error) {
    message.value =
      error.statusCode === 429
        ? "Слишком много попыток. Попробуйте через 15 минут."
        : error.statusCode === 401
          ? "Неверный PIN. Попробуйте ещё раз."
          : "Не удалось войти. Проверьте подключение и настройку PIN.";
    digits.value = [];
  } finally {
    busy.value = false;
    await nextTick();
    fields.value?.querySelector("input")?.focus();
  }
}
onMounted(() => sessionStorage.removeItem("family-chat"));
</script>
<template>
  <main class="pin-page">
    <form class="panel pin-form" @submit.prevent="enter">
      <LockKeyhole :size="30" aria-hidden="true" />
      <h1>Семейный стол</h1>
      <p id="pin-label">Введите семейный PIN</p>
      <div ref="fields">
        <B24PinInput
          v-model="digits"
          aria-labelledby="pin-label"
          type="number"
          :length="4"
          mask
          autofocus
          :disabled="busy"
          placeholder="○"
        />
      </div>
      <p v-if="message" role="alert">{{ message }}</p>
      <button class="primary wide" :disabled="busy || digits.length !== 4">
        {{ busy ? "Входим…" : "Войти" }}
      </button>
    </form>
  </main>
</template>
<style scoped>
.pin-page {
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: 20px;
}
.pin-form {
  width: min(100%, 360px);
  text-align: center;
  padding: 28px 20px;
}
.pin-form h1 {
  font-size: 2.1rem;
  margin: 14px 0;
}
.pin-form :deep([data-slot="root"]) {
  display: flex;
  justify-content: center;
  gap: 10px;
}
.pin-form :deep(input[data-slot="base"]) {
  width: 50px;
  height: 54px;
  text-align: center;
  font-size: 24px;
  padding: 4px;
}
</style>
