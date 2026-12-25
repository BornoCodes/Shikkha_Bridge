export const field = (data: FormData, key: string) =>
  String(data.get(key) ?? "").trim();
export const id = () => crypto.randomUUID();
export const fileData = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
