<script setup>
import { ru } from "@bxshefby/b24ui-nuxt/locale";
const MenuView = defineAsyncComponent(() => import("./MenuView.vue"));

const login = useRoute().path === "/login";
function restored(e) {
  if (e.persisted) window.location.reload();
}
onMounted(() => window.addEventListener("pageshow", restored));
onBeforeUnmount(() => window.removeEventListener("pageshow", restored));
</script>
<template>
  <B24App :locale="ru" :toaster="{ position: 'top-center' }">
    <PinLogin v-if="login" />
    <MenuView v-else />
  </B24App>
</template>
