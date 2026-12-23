// Class names shown without repeating themselves. A studio that names its
// levels "Salsa 1" (as the setup checklist suggests), under the type
// "Salsa" and with level 1, should read "Salsa 1", not "Salsa Salsa 1 1".

const norm = (value) => String(value ?? "").trim().toLowerCase();

export const classLabel = ({ type, name, level }) => {
  const cleanName = String(name ?? "").trim();
  const cleanType = String(type ?? "").trim();
  const words = norm(cleanName).split(/\s+/);
  const typeRepeats =
    cleanType && (norm(cleanName) === norm(cleanType) || norm(cleanName).startsWith(`${norm(cleanType)} `));
  const levelRepeats = norm(level) !== "" && words[words.length - 1] === norm(level);
  return [typeRepeats ? "" : cleanType, cleanName, levelRepeats ? "" : level]
    .filter((part) => part !== null && part !== undefined && part !== "")
    .join(" ");
};

// The database views build "name level" themselves (class_info), so
// "Salsa 1" at level 1 arrives as "Salsa 1 1". For display only: searches
// must keep the original text.
export const tidyClassInfo = (info) =>
  typeof info === "string" ? info.replace(/(^|\s)(\d+)\s+\2$/, "$1$2") : info;
