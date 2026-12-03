// Validation rules shared by the browser (window.PotRules) and the server (require).
// One source of truth, so the form and the API can never disagree.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PotRules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const NAME_MAX = 40;

  // Allow-list, not a block-list: anything not named here is rejected.
  // First character: a letter or digit in any language.
  // Then: letters, combining marks (accents), digits, plain spaces and  . , ' ’ & ( ) -
  // That leaves out < > " ` ; \ / control characters, zero-width and right-to-left override
  // characters, tabs and line breaks. 1 to 40 characters in total.
  const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,'’&()-]{0,39}$/u;
  // Four or more accent marks in a row is "zalgo" text that breaks layouts.
  const STACKED_MARKS = /\p{M}{4,}/u;

  // Cups: 0.01 to 1000, at most two decimals, no sign, no exponent, no leading zeros.
  // The lookahead rejects 0, 0.0 and 0.00.
  const CAPACITY_PATTERN = /^(?=[0.]*[1-9])(?:1000(?:\.0{1,2})?|(?:[1-9]\d{0,2}|0)(?:\.\d{1,2})?)$/;
  // Same shape as capacity, but 0 is allowed (an empty pot).
  const LEVEL_PATTERN = /^(?:1000(?:\.0{1,2})?|(?:[1-9]\d{0,2}|0)(?:\.\d{1,2})?)$/;
  // A change of level: optional minus sign, up to 9999.99.
  const DELTA_PATTERN = /^-?(?:0|[1-9]\d{0,3})(?:\.\d{1,2})?$/;

  // The URL of one pot: /api/pots/<id>. Ids are 1 to 10 digits with no leading zero,
  // so odd values never reach the database.
  const ID_ROUTE_PATTERN = /^\/api\/pots\/([1-9]\d{0,9})$/;

  // Composes accents into single characters, trims the ends, collapses runs of spaces.
  const normalizeName = (s) => s.normalize('NFC').trim().replace(/ {2,}/g, ' ');

  // Both functions return '' when the value is fine, otherwise a message to show the person.
  function nameError(name) {
    if (name.length === 0) return 'Name is required.';
    if ([...name].length > NAME_MAX) return `Name must be ${NAME_MAX} characters or fewer.`;
    if (STACKED_MARKS.test(name)) return 'Name has too many accent marks in a row.';
    if (!NAME_PATTERN.test(name)) {
      return "Name can use letters, numbers, spaces and . , ' & ( ) - only, and must start with a letter or number.";
    }
    return '';
  }

  function capacityError(text) {
    return CAPACITY_PATTERN.test(text) ? '' : 'Capacity must be a number from 0.01 to 1000 with at most 2 decimal places.';
  }

  return { NAME_MAX, NAME_PATTERN, STACKED_MARKS, CAPACITY_PATTERN, LEVEL_PATTERN, DELTA_PATTERN, ID_ROUTE_PATTERN, normalizeName, nameError, capacityError };
});
