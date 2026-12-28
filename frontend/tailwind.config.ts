import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#000000",
        surface: "#0A0D14",
        card: "#111622",
      },
    },
  },
  plugins: [],
};

export default config;
