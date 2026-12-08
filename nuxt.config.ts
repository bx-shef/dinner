export default defineNuxtConfig({
  compatibilityDate: "2025-12-01",
  modules: ["@bxshefby/b24ui-nuxt"],
  devtools: { enabled: false },
  ssr: false,
  app: {
    head: {
      title: "Семейный стол",
      htmlAttrs: { lang: "ru" },
      meta: [{ name: "theme-color", content: "#f9f7f1" }],
    },
  },
  nitro: {
    externals: {
      external: ["@electric-sql/pglite", "onnxruntime-node", "sharp"],
    },
  },
});
