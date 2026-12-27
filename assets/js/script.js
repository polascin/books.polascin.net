document.addEventListener("DOMContentLoaded", () => {
  // Search and filter logic
  const searchInput = document.getElementById("search-books");
  const categorySelect = document.getElementById("category-filter");
  const languageSelect = document.getElementById("language-filter");
  const bookCards = document.querySelectorAll(".book-item");
  const resultsCount = document.getElementById("results-count");
  const noResults = document.getElementById("no-results");
  const emptyStatus = document.getElementById("catalog-empty-status");
  const clearFilters = document.getElementById("clear-catalog-filters");
  let wasEmpty = false;

  function normalizeIdentifier(value) {
    // Allow ISBN/ID queries without matching hyphen, dash or space placement.
    // Keep this class aligned with catalogNormalizeIdentifier(). U+0085 is not
    // JavaScript whitespace and must stay, or the reload filter diverges.
    return String(value || "")
      .toLowerCase()
      .replace(
        /[\s\u002D\u00AD\u2010\u2011\u2012\u2013\u2014\u2212\uFE63\uFF0D]+/g,
        "",
      );
  }

  function readSearchTerm() {
    // Same boundary as catalogRequestText('q', 200): trim, then cap.
    // String.prototype.trim includes U+00A0. PHP must use catalogTrim(),
    // because trim() would leave that padding and miss the same query.
    // Internal spaces stay so an ISBN can still be typed in groups.
    const query = searchInput ? searchInput.value.trim() : "";
    return Array.from(query).slice(0, 200).join("");
  }

  function filterBooks(event) {
    const searchTerm = readSearchTerm().toLowerCase();
    const searchIdentifier = normalizeIdentifier(searchTerm);
    const categoryTerm = categorySelect
      ? categorySelect.value.toLowerCase()
      : "";
    const languageTerm = languageSelect
      ? languageSelect.value.toLowerCase()
      : "";
    let visibleCount = 0;

    bookCards.forEach((card) => {
      const title = (card.getAttribute("data-title") || "").toLowerCase();
      const author = (card.getAttribute("data-author") || "").toLowerCase();
      const identifier = normalizeIdentifier(
        card.getAttribute("data-identifier"),
      );
      const category = card.getAttribute("data-category")?.toLowerCase() || "";
      const language = card.getAttribute("data-language")?.toLowerCase() || "";

      const matchesSearch =
        title.includes(searchTerm) ||
        author.includes(searchTerm) ||
        (searchIdentifier !== "" && identifier.includes(searchIdentifier));
      const matchesCategory = categoryTerm === "" || category === categoryTerm;
      const matchesLanguage = languageTerm === "" || language === languageTerm;

      const visible = matchesSearch && matchesCategory && matchesLanguage;
      // Apply each result immediately. Delayed hiding from an older query
      // must never override the current query or leave hidden links focusable.
      card.hidden = !visible;
      if (visible) {
        visibleCount += 1;
      }
    });

    if (resultsCount) {
      resultsCount.textContent = String(visibleCount);
    }

    const showEmpty = visibleCount === 0;
    if (noResults) {
      // Prefer the HTML hidden attribute (same as .book-item cards) over a
      // utility class, so empty-state visibility cannot diverge from CSS.
      noResults.hidden = !showEmpty;
    }
    if (emptyStatus) {
      // Mirror the visual empty panel into the live status region (WCAG 4.1.3).
      emptyStatus.hidden = !showEmpty;
    }
    // When a long grid collapses to zero matches, bring the empty panel into
    // view once (not on every keystroke while already empty).
    // The first call has no event: the server already placed the panel, and
    // scrolling on load hides the query the visitor still needs to edit.
    if (event && showEmpty && !wasEmpty && noResults) {
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      noResults.scrollIntoView({
        block: "nearest",
        behavior: reduceMotion ? "auto" : "smooth",
      });
    }
    wasEmpty = showEmpty;

    // Initial load already has the server-rendered query in the address bar.
    // Writing it again on every page view would drop unrelated parameters.
    if (event) {
      writeFilterUrl();
    }

    // If filtering hid the card that still holds keyboard focus, restore
    // focus to the control that triggered the filter (select or search)
    // so Tab order is not yanked to search after a category/language change.
    const trapped = document.activeElement?.closest?.(".book-item");
    if (trapped?.hidden) {
      const source = event?.currentTarget;
      const restore =
        source === categorySelect || source === languageSelect
          ? source
          : searchInput;
      restore?.focus({ preventScroll: true });
    }
  }

  function writeFilterUrl() {
    // The DOM test harness has no location. Leave the address bar alone there.
    if (
      !window.location ||
      !window.history ||
      typeof window.history.replaceState !== "function"
    ) {
      return;
    }

    const params = new URLSearchParams();
    const query = readSearchTerm();
    const category = (categorySelect ? categorySelect.value : "").slice(0, 100);
    const language = (languageSelect ? languageSelect.value : "").slice(0, 100);
    if (query !== "") {
      params.set("q", query);
    }
    if (category !== "") {
      params.set("category", category);
    }
    if (language !== "") {
      params.set("language", language);
    }

    const path = window.location.pathname || "/catalog";
    const next = params.toString() ? `${path}?${params.toString()}` : path;
    const current = `${path}${window.location.search || ""}`;
    if (current !== next) {
      window.history.replaceState(null, "", next);
    }
  }

  function clearCatalogFilters(event) {
    // The control is a link to /catalog so it still works with scripts off.
    if (event && typeof event.preventDefault === "function") {
      event.preventDefault();
    }
    if (searchInput) {
      searchInput.value = "";
    }
    if (categorySelect) {
      categorySelect.value = "";
    }
    if (languageSelect) {
      languageSelect.value = "";
    }
    filterBooks();
    writeFilterUrl();
    if (searchInput) {
      searchInput.focus({ preventScroll: true });
    }
  }

  if (searchInput) {
    searchInput.addEventListener("input", filterBooks);
  }
  if (categorySelect) {
    categorySelect.addEventListener("change", filterBooks);
  }
  if (languageSelect) {
    languageSelect.addEventListener("change", filterBooks);
  }
  if (clearFilters) {
    clearFilters.addEventListener("click", clearCatalogFilters);
  }
  const filterForm = document.getElementById("catalog-filters");
  if (filterForm) {
    filterForm.addEventListener("submit", (event) => {
      if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
      }
      filterBooks(event);
    });
  }
  if (searchInput || categorySelect || languageSelect) {
    filterBooks();
  }
});
