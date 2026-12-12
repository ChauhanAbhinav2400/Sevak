import ts from 'typescript-eslint';
import globals from 'globals';
export default ts.config({ignores:['**/dist/**','**/.next/**','**/next-env.d.ts','.local/**','node_modules/**','**/node_modules/**']}, ...ts.configs.recommended,{files:['**/*.cjs','**/tailwind.config.js','**/postcss.config.js'],rules:{'@typescript-eslint/no-require-imports':'off'}}, {languageOptions:{globals:{...globals.node,...globals.browser}},rules:{'@typescript-eslint/no-explicit-any':'off','@typescript-eslint/no-unused-vars':['error',{argsIgnorePattern:'^_',varsIgnorePattern:'^_'}]}});
