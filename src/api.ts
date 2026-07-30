import type { RuntimeRequest, RuntimeResponse } from "./types";

export const sendRequest = async <T>(request: RuntimeRequest): Promise<T> => {
  const response = (await chrome.runtime.sendMessage(
    request,
  )) as RuntimeResponse<T>;
  if (!response?.ok) {
    throw new Error(response?.error ?? "ClashFlow background is unavailable.");
  }
  return response.result;
};

export const openDashboard = async (): Promise<void> => {
  await chrome.runtime.openOptionsPage();
};
