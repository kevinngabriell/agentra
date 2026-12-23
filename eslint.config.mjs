import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Accessibility rules beyond what eslint-config-next enables (FF-25). Chakra's Box/Flex render as
  // plain elements, so they are mapped to div to be checked too. Errors: new code must pass them.
  {
    settings: { "jsx-a11y": { polymorphicPropName: "as", components: { Box: "div", Flex: "div", Text: "p", Input: "input", Textarea: "textarea", Button: "button", IconButton: "button" } } },
    rules: {
      "jsx-a11y/click-events-have-key-events": "error",
      "jsx-a11y/no-static-element-interactions": "error",
      "jsx-a11y/interactive-supports-focus": "error",
      "jsx-a11y/anchor-is-valid": "error",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
