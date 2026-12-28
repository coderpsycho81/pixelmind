/** Hands a dropped or picked file from the dashboard to the import screen. */
let file: File | null = null;

export const setPendingFile = (next: File | null) => { file = next; };
export const takePendingFile = (): File | null => {
  const taken = file;
  file = null;
  return taken;
};
