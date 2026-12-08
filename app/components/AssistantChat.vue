<script setup>
import { ref, onBeforeUnmount, onMounted } from "vue";
const emit = defineEmits(["photo"]);
const draft = ref(""),
  messages = ref([]),
  busy = ref(false),
  recording = ref(false),
  notice = ref("");
let recorder,
  stream,
  timer,
  gone = false;
onMounted(() => {
  try {
    messages.value = JSON.parse(sessionStorage.getItem("family-chat") || "[]");
  } catch {}
});
const stop = () => {
  if (recorder?.state === "recording") recorder.stop();
};
onBeforeUnmount(() => {
  gone = true;
  stop();
  stream?.getTracks().forEach((t) => t.stop());
  clearTimeout(timer);
  window.speechSynthesis?.cancel();
});
async function mic() {
  if (recording.value) {
    stop();
    return;
  }
  notice.value = "";
  try {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      throw Error("Микрофон доступен через HTTPS или localhost.");
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (gone) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    recorder = new MediaRecorder(stream);
    const chunks = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = async () => {
      clearTimeout(timer);
      recording.value = false;
      stream.getTracks().forEach((t) => t.stop());
      if (gone) return;
      busy.value = true;
      try {
        const data = new FormData();
        data.append("kind", "voice");
        data.append(
          "file",
          new Blob(chunks, { type: recorder.mimeType }),
          "voice",
        );
        draft.value = (
          await $fetch("/api/media", { method: "POST", body: data })
        ).text;
      } catch (e) {
        notice.value = e.data?.data?.message || "Запись не удалось распознать.";
      } finally {
        busy.value = false;
      }
    };
    recorder.start();
    recording.value = true;
    timer = setTimeout(stop, 60000);
  } catch (e) {
    notice.value = e.message;
  }
}
async function send() {
  const content = draft.value.trim();
  if (!content || busy.value) return;
  busy.value = true;
  notice.value = "";
  const next = [...messages.value, { role: "user", content }].slice(-15);
  try {
    const r = await $fetch("/api/chat", {
      method: "POST",
      body: { messages: next.map(({ role, content }) => ({ role, content })) },
    });
    messages.value = [
      ...next,
      { role: "assistant", content: r.text, source: r.source },
    ];
    sessionStorage.setItem("family-chat", JSON.stringify(messages.value));
    draft.value = "";
  } catch {
    notice.value = "Ответ недоступен. Сообщение сохранено в поле ввода.";
  } finally {
    busy.value = false;
  }
}
function speak(text) {
  if (!window.speechSynthesis) {
    notice.value = "Озвучивание недоступно в этом браузере.";
    return;
  }
  const msg = new SpeechSynthesisUtterance(text);
  msg.lang = "ru-RU";
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(msg);
}
</script>
<template>
  <B24Card
    title="Помощник на кухне"
    description="Спросите о меню, остатках или покупках."
    ><div class="stack">
      <div v-for="(m, i) in messages" :key="i" class="message">
        <small>{{ m.role === "user" ? "Вы" : m.source }}</small>
        <p>{{ m.content }}</p>
        <B24Button
          v-if="m.role === 'assistant'"
          label="Озвучить"
          @click="speak(m.content)"
        />
      </div>
      <B24FormField label="Сообщение"
        ><B24Textarea
          v-model="draft"
          maxlength="2000"
          placeholder="Что купить на два дня?"
      /></B24FormField>
      <div class="actions">
        <B24Button
          :disabled="busy"
          :icon="
            recording ? 'i-bx24-outline-stop-m' : 'i-bx24-outline-microphone-on'
          "
          :label="recording ? 'Завершить' : 'Записать'"
          @click="mic"
        /><B24Button
          icon="i-bx24-outline-camera"
          label="Фото"
          @click="emit('photo')"
        /><B24Button
          color="air-primary"
          :disabled="busy || recording || !draft.trim()"
          icon="i-bx24-outline-send"
          label="Отправить"
          @click="send"
        />
      </div>
      <p v-if="busy || notice" role="status">
        {{ busy ? "Обработка…" : notice }}
      </p>
    </div></B24Card
  >
</template>
