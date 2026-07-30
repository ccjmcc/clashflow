export const downloadTextFile = (
  filename: string,
  content: string,
  mimeType = "application/json",
): void => {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
};

export const readTextFile = async (file: File): Promise<string> => {
  if (file.size > 1_000_000) throw new Error("Import is larger than 1 MB.");
  return file.text();
};
