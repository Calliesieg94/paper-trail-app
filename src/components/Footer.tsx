import { DISCLAIMER_TEXT } from "../config";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-[#E3E6EE] bg-white">
      <div className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6">
        <p className="text-xs leading-relaxed text-[#4B5563]">
          {DISCLAIMER_TEXT}
        </p>
      </div>
    </footer>
  );
}
