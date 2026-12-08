export default defineNuxtConfig({
  compatibilityDate: "2025-12-01",
  css: ["~/style.css"],
  modules: ["@bxshefby/b24ui-nuxt"],
  devtools: { enabled: false },
  ssr: false,
  app: {
    head: {
      title: "Семейный стол",
      htmlAttrs: { lang: "ru" },
      meta: [
        { name: "theme-color", content: "#ffffff" },
        {
          name: "viewport",
          content: "width=device-width, initial-scale=1, viewport-fit=cover",
        },
      ],
    },
  },
  nitro: {
    externals: {
      external: ["@electric-sql/pglite", "onnxruntime-node", "sharp"],
    },
  },
});
