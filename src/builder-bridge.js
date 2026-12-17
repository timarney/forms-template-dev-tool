(() => {
  document.addEventListener("gc-forms-inspector-load-template", async (event) => {
    const request = JSON.parse(event.detail);
    try {
      if (typeof window.useTemplateStore?.setTemplate !== "function") {
        throw new Error("Open a form builder with the development template store enabled.");
      }
      await window.useTemplateStore.setTemplate(request.template);
      document.dispatchEvent(new CustomEvent("gc-forms-inspector-load-result", {
        detail: JSON.stringify({ id: request.id }),
      }));
    } catch (error) {
      document.dispatchEvent(new CustomEvent("gc-forms-inspector-load-result", {
        detail: JSON.stringify({ id: request.id, error: error instanceof Error ? error.message : String(error) }),
      }));
    }
  });
})();
