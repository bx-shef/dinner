<script setup>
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
    <B24Card class="pin-form"
      ><form @submit.prevent="enter">
        <B24Icon name="i-bx24-outline-lock-l" class="size-8 text-primary" />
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
        <B24Button
          type="submit"
          block
          color="air-primary"
          :disabled="busy || digits.length !== 4"
        >
          {{ busy ? "Входим…" : "Войти" }}
        </B24Button>
      </form></B24Card
    >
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
}
.pin-form form {
  display: grid;
  gap: 12px;
  justify-items: center;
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
