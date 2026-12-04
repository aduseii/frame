import { useRef } from "react";

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif";

export function useFilePicker() {
  const ref = useRef<HTMLInputElement>(null);
  return {
    ref,
    open: () => ref.current?.click(),
  };
}

export function HiddenFileInput({
  inputRef,
  multiple,
  onFiles,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
}) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept={ACCEPT}
      multiple={multiple}
      className="sr-only"
      tabIndex={-1}
      onChange={(e) => {
        const list = e.target.files;
        if (!list?.length) return;
        onFiles([...list]);
        e.target.value = "";
      }}
    />
  );
}
