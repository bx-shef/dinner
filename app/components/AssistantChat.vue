<script setup>
import { ref, onBeforeUnmount, onMounted } from "vue";
import { Mic, Square, Send, Volume2, Camera } from "lucide-vue-next";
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
  <section class="panel">
    <h2>Помощник на кухне</h2>
    <p class="muted">Спросите о меню, остатках или покупках.</p>
    <div v-for="(m, i) in messages" :key="i" class="message">
      <small>{{ m.role === "user" ? "Вы" : m.source }}</small>
      <p>{{ m.content }}</p>
      <button v-if="m.role === 'assistant'" @click="speak(m.content)">
        <Volume2 :size="16" /> Озвучить
      </button>
    </div>
    <label
      >Сообщение<textarea
        v-model="draft"
        maxlength="2000"
        placeholder="Что купить на два дня?"
      />
    </label>
    <div class="actions">
      <button :disabled="busy" @click="mic">
        <component :is="recording ? Square : Mic" :size="17" />{{
          recording ? "Завершить" : "Записать"
        }}</button
      ><button @click="emit('photo')"><Camera :size="17" /> Фото</button
      ><button
        class="primary"
        :disabled="busy || recording || !draft.trim()"
        @click="send"
      >
        <Send :size="16" /> Отправить
      </button>
    </div>
    <p role="status">{{ busy ? "Обработка…" : notice }}</p>
  </section>
</template>
