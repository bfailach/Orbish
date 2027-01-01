// The national flags of the languages, all drawn three to two so that they match in a row.

const bands = (...colours) => colours.map((colour, i) => `<path fill="${colour}" d="M${i * 10} 0h10v20h-10z"/>`).join("");

/** A star with five points. One of them points to `turn`, in degrees from the top, clockwise. */
function star(x, y, size, turn = 0) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const angle = ((i * 36 + turn) * Math.PI) / 180;
    const reach = i % 2 ? size * 0.382 : size;
    return `${(x + reach * Math.sin(angle)).toFixed(2)} ${(y - reach * Math.cos(angle)).toFixed(2)}`;
  });
  return `M${points.join("L")}z`;
}

/** A small star of China's flag, which points to the middle of the large one. */
const small = (x, y) => star(x, y, 1, (Math.atan2(5 - x, y - 5) * 180) / Math.PI);

const FLAGS = {
  it: bands("#009246", "#ffffff", "#ce2b37"),
  fr: bands("#0055a4", "#ffffff", "#ef4135"),
  zh: `<path fill="#ee1c25" d="M0 0h30v20h-30z"/><path fill="#ffff00" d="${star(5, 5, 3)}${small(10, 2)}${small(12, 4)}${small(12, 7)}${small(10, 9)}"/>`,
};

/** The flag of a language, by its id in languages.js. */
export const flag = (id) => (Object.hasOwn(FLAGS, id) ? `<svg class="flag" viewBox="0 0 30 20" aria-hidden="true">${FLAGS[id]}</svg>` : "");
