/**
 * Small conveniences for the product/category admin forms:
 *
 * 1. Every text input gets an "x" button that clears it in one click.
 * 2. The price field turns "180" into "180.00" when the admin leaves the field,
 *    so prices are always shown to the centavo.
 */
(function () {
  "use strict";

  var CLEARABLE_TYPES = ["text", "search", "email", "url", "tel", "number"];

  function isClearable(input) {
    var type = (input.getAttribute("type") || "text").toLowerCase();
    return CLEARABLE_TYPES.indexOf(type) !== -1 && !input.readOnly && !input.disabled;
  }

  function addClearButton(input) {
    if (input.dataset.clearableReady) return;
    input.dataset.clearableReady = "1";

    var wrap = document.createElement("span");
    wrap.className = "clearable-input";
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);

    var button = document.createElement("button");
    button.type = "button";
    button.className = "clearable-input__button";
    button.title = "Clear";
    button.setAttribute("aria-label", "Clear this field");
    button.innerHTML = "&times;";
    wrap.appendChild(button);

    function sync() {
      wrap.classList.toggle("has-value", input.value !== "");
    }
    sync();
    input.addEventListener("input", sync);
    input.addEventListener("change", sync);

    button.addEventListener("click", function () {
      input.value = "";
      sync();
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      input.focus();
    });
  }

  function formatPriceOnBlur(input) {
    if (input.id !== "id_price_php") return;
    function format() {
      var value = input.value.trim();
      if (!/^\d+(\.\d{1,2})?$/.test(value)) return;
      input.value = Number(value).toFixed(2); // 180 -> 180.00
    }
    input.addEventListener("blur", format);
    input.addEventListener("change", format);
  }

  function enhance() {
    var forms = document.querySelectorAll("#product_form, #category_form");
    forms.forEach(function (form) {
      form.querySelectorAll("input").forEach(function (input) {
        if (!isClearable(input)) return;
        addClearButton(input);
        formatPriceOnBlur(input);
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", enhance);
  } else {
    enhance();
  }
})();
