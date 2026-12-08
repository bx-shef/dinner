<script setup>
import MenuView from "./MenuView.vue";
import "./style.css";

const login = useRoute().path === "/login";
function restored(e) {
  if (e.persisted) window.location.reload();
}
onMounted(() => window.addEventListener("pageshow", restored));
onBeforeUnmount(() => window.removeEventListener("pageshow", restored));
</script>
<template>
  <PinLogin v-if="login" />
  <MenuView v-else />
</template>
