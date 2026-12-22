import { createContext, useContext } from "react";

export const AuthPromptContext = createContext(null);

export function useRequireLogin() {
  return useContext(AuthPromptContext);
}
