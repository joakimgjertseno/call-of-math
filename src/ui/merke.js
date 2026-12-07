// Lite merke øverst i HUD-en som viser om runden er Test og/eller Formler
export const modusMerke = (test, formler) => [
  formler ? '<div class="testmerke formelmerke">FORMLER – gjenkjenn formelen</div>' : '',
  test ? '<div class="testmerke">TEST – tiden lagres ikke</div>' : '',
].join('');
