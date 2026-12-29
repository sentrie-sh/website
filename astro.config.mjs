// @ts-check
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import { sentrieGrammar } from "./src/sentrie-grammar.ts";
import { sentrieCodeTheme } from "./src/code-theme.ts";

// https://astro.build/config
export default defineConfig({
  site: process.env.ASTRO_SITE_URL || "https://sentrie.sh",
  trailingSlash: "ignore",
  redirects: {
    "/reference/function-chaining": "/reference/pipelining",
  },
  prefetch: {
    defaultStrategy: "viewport",
    prefetchAll: true,
  },
  integrations: [
    starlight({
      title: "Sentrie",
      logo: {
        light: "./src/assets/logo-light.svg",
        dark: "./src/assets/logo-dark.svg",
      },
      customCss: ["./src/styles/theme.css", "./src/styles/landing.css"],
      components: {
        Hero: "./src/components/Hero.astro",
      },
      credits: true,
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/sentrie-sh/sentrie",
        },
      ],
      sidebar: [
        {
          label: "Getting Started",
          items: [
            {
              label: "Overview",
              slug: "getting-started",
            },
            {
              label: "Quick Glance",
              slug: "quick-glance",
            },
            {
              label: "Introduction & Core Philosophy",
              slug: "getting-started/introduction",
            },
            {
              label: "What is Sentrie?",
              slug: "getting-started/what-is-sentrie",
            },
            {
              label: "What is Policy as Code?",
              slug: "getting-started/what-is-policy-as-code",
            },
            {
              label: "Why Sentrie?",
              slug: "getting-started/why-sentrie",
            },
            { label: "Quick Start", slug: "getting-started/quick-start" },
            { label: "Installation", slug: "getting-started/installation" },
            {
              label: "Writing your first Policy",
              slug: "getting-started/writing-your-first-policy",
            },
            {
              label: "Running your Policy",
              slug: "getting-started/running-your-policy",
            },
            { label: "Enforcement", slug: "getting-started/enforcement" },
          ],
        },
        {
          label: "Guides",
          items: [
            { label: "Testing Policies", slug: "guides/testing-policies" },
            {
              label: "Policy Design Best Practices",
              slug: "guides/policy-design-best-practices",
            },
            {
              label: "Deployment and Security",
              slug: "guides/deployment-and-security",
            },
          ],
        },
        {
          label: "Language Concepts",
          items: [
            {
              label: "Type System & Shapes Overview",
              slug: "language-concepts/type-system-shapes",
            },
            {
              label: "Policy Composition",
              slug: "language-concepts/policy-composition",
            },
            {
              label: "Pattern Matching & Conditionals",
              slug: "language-concepts/pattern-matching-conditionals",
            },
          ],
        },
        {
          label: "Structure of a Policy Pack",
          items: [
            {
              label: "Overview",
              slug: "structure-of-a-policy-pack/overview",
            },
            {
              label: "Pack File",
              slug: "structure-of-a-policy-pack/packfile",
            },
            {
              label: "Program File",
              slug: "structure-of-a-policy-pack/program-file",
            },
            {
              label: "TypeScript File",
              slug: "structure-of-a-policy-pack/typescript-file",
            },
            {
              label: "Example Pack",
              slug: "structure-of-a-policy-pack/example-pack",
            },
          ],
        },
        {
          label: "Running Sentrie",
          items: [
            {
              label: "Executing Policies",
              slug: "running-sentrie/executing-policies",
            },
            {
              label: "Serving Policies",
              slug: "running-sentrie/serving-policies",
            },
          ],
        },
        {
          label: "Reference",
          items: [
            {
              label: "Overview",
              slug: "reference",
            },
            {
              label: "Identifiers",
              slug: "reference/identifiers",
            },
            {
              label: "Types and Values",
              slug: "reference/types-and-values",
            },
            {
              label: "Constraints",
              slug: "reference/constraints",
            },
            {
              label: "Trinary Values",
              slug: "reference/trinary",
            },
            {
              label: "Shapes",
              slug: "reference/shapes",
            },
            {
              label: "Namespaces",
              slug: "reference/namespaces",
            },
            {
              label: "Policies",
              slug: "reference/policies",
            },
            {
              label: "Policy metadata",
              slug: "reference/policy-metadata",
            },
            {
              label: "Facts",
              slug: "reference/facts",
            },
            {
              label: "Pack data",
              slug: "reference/pack-data",
            },
            {
              label: "Rules",
              slug: "reference/rules",
            },
            {
              label: "Composing Rules",
              slug: "reference/composing-rules",
            },
            {
              label: "Derives",
              slug: "reference/derives",
            },
            {
              label: "Exporting and Importing Rules",
              slug: "reference/exporting-and-importing-rules",
            },
            {
              label: "Intermediate Values",
              slug: "reference/let",
            },
            {
              label: "Arithmetic Operations",
              slug: "reference/arithmetic-operations",
            },
            {
              label: "Boolean Operations",
              slug: "reference/boolean-operations",
            },
            {
              label: "Membership Operations",
              slug: "reference/membership-operations",
            },
            {
              label: "Using Functions",
              slug: "reference/functions",
            },
            {
              label: "Built-in Functions",
              slug: "reference/built-in-functions",
            },
            {
              label: "Pipelining",
              slug: "reference/pipelining",
            },
            {
              label: "Using TypeScript",
              slug: "reference/using-typescript",
            },
            {
              label: "Precedence",
              slug: "reference/precedence",
            },
            {
              label: "Errors",
              slug: "reference/errors",
            },
            {
              label: "Security and Permissions",
              slug: "reference/security-and-permissions",
            },
            {
              label: "Runfile",
              slug: "reference/runfile",
            },
            {
              label: "External Data",
              slug: "reference/external-data",
            },
            {
              label: "Capabilities",
              slug: "reference/capabilities",
            },
          ],
        },
        {
          label: "TypeScript Modules",
          items: [
            { label: "Overview", slug: "reference/typescript_modules" },
            {
              label: "JavaScript Globals",
              slug: "reference/typescript_modules/sentrie/js",
            },
            {
              label: "Collection",
              slug: "reference/typescript_modules/sentrie/collection",
            },
            {
              label: "Crypto",
              slug: "reference/typescript_modules/sentrie/crypto",
            },
            {
              label: "Encoding",
              slug: "reference/typescript_modules/sentrie/encoding",
            },
            {
              label: "Hash",
              slug: "reference/typescript_modules/sentrie/hash",
            },
            {
              label: "JSON",
              slug: "reference/typescript_modules/sentrie/json",
            },
            { label: "JWT", slug: "reference/typescript_modules/sentrie/jwt" },
            { label: "Net", slug: "reference/typescript_modules/sentrie/net" },
            {
              label: "Regex",
              slug: "reference/typescript_modules/sentrie/regex",
            },
            {
              label: "Semver",
              slug: "reference/typescript_modules/sentrie/semver",
            },
            {
              label: "Time",
              slug: "reference/typescript_modules/sentrie/time",
            },
            { label: "URL", slug: "reference/typescript_modules/sentrie/url" },
            {
              label: "UUID",
              slug: "reference/typescript_modules/sentrie/uuid",
            },
          ],
        },
        {
          label: "Extensibility",
          items: [
            {
              label: "Writing Custom TypeScript Modules",
              slug: "extensibility/writing-custom-typescript-modules",
            },
          ],
        },
        {
          label: "CLI Reference",
          items: [
            { label: "Overview", slug: "cli-reference" },
            { label: "sentrie exec", slug: "cli-reference/exec" },
            { label: "sentrie fmt", slug: "cli-reference/fmt" },
            { label: "sentrie bench", slug: "cli-reference/bench" },
            { label: "sentrie init", slug: "cli-reference/init" },
            { label: "sentrie serve", slug: "cli-reference/serve" },
            { label: "sentrie validate", slug: "cli-reference/validate" },
          ],
        },
        {
          label: "Troubleshooting",
          items: [
            { label: "Overview", slug: "troubleshooting" },
            { label: "Common Errors", slug: "troubleshooting/common-errors" },
          ],
        },
        {
          label: "Deployment & Operations",
          items: [
            {
              label: "Running as a Service",
              slug: "deployment-operations/running-as-service",
            },
          ],
        },
      ],
      expressiveCode: {
        themes: [sentrieCodeTheme],
        useStarlightUiThemeColors: false,
        styleOverrides: {
          borderRadius: "6px",
          borderColor: "#2f343e",
          codeFontFamily: "var(--font-mono)",
          codeFontSize: "0.8125rem",
          codeLineHeight: "1.67",
          uiFontFamily: "var(--font-sans)",
          frames: {
            shadowColor: "transparent",
            editorTabBarBackground: "#2f343e",
            editorActiveTabBackground: "#282c33",
            editorActiveTabIndicatorTopColor: "#1a6ae0",
            editorActiveTabIndicatorBottomColor: "transparent",
            editorTabBarBorderBottomColor: "#2f343e",
            terminalTitlebarBackground: "#2f343e",
            terminalTitlebarBorderBottomColor: "#2f343e",
            terminalBackground: "#282c33",
            frameBoxShadowCssValue: "none",
          },
        },
        shiki: {
          langs: [sentrieGrammar],
        },
      },
    }),
  ],
});
