export function emptyStep() {
  return { instruction: "", timer_seconds: 0, image_url: "", image_file: null, image_preview: "" };
}

export function recipeFormValues(recipe, categories = []) {
  const ingredients = recipe?.ingredients?.map(item => ({
    name: item.name ?? "",
    quantity: [item.quantity, item.unit].filter(value => value != null).join(" ").trim(),
  }));
  const steps = recipe?.steps?.map(step => ({
    ...emptyStep(),
    instruction: step.instruction || "",
    timer_seconds: Number(step.timer_seconds) || 0,
    image_url: step.image_url || "",
  }));

  return {
    title: recipe?.title ?? "",
    description: recipe?.description ?? "",
    coverImageUrl: recipe?.cover_image_url || recipe?.coverImageUrl || "",
    coverImageFile: null,
    coverImagePreview: "",
    prepTime: recipe ? (recipe.prep_time_minutes ?? recipe.prepTimeMinutes ?? 0) : 15,
    cookTime: recipe ? (recipe.cook_time_minutes ?? recipe.cookTimeMinutes ?? 0) : 15,
    servings: recipe?.servings || 4,
    calories: recipe ? (recipe.calories ?? 0) : 350,
    difficulty: recipe?.difficulty || "dễ",
    selectedCategoryId: recipe?.categories?.[0]?.id ?? categories[0]?.id ?? "",
    ingredients: ingredients?.length ? ingredients : [{ name: "", quantity: "" }],
    steps: steps?.length ? steps : [emptyStep()],
  };
}

function formatIngredient(item) {
  const quantity = item.quantity.trim();
  const match = quantity.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z\u00C0-\u1EF9]+)?$/);
  return { name: item.name.trim(), quantity: match?.[1] ?? quantity, unit: match?.[2] ?? "" };
}

export function recipePayload(form) {
  return {
    title: form.title,
    description: form.description,
    cover_image_url: form.coverImageUrl || "https://images.unsplash.com/photo-1596797038530-2c107229654b",
    coverImageFile: form.coverImageFile,
    prep_time_minutes: Number(form.prepTime) || 0,
    cook_time_minutes: Number(form.cookTime) || 0,
    servings: Number(form.servings) || 4,
    calories: Number(form.calories) || 0,
    difficulty: form.difficulty,
    ingredients: form.ingredients.filter(item => item.name.trim()).map(formatIngredient),
    steps: form.steps.filter(step => step.instruction.trim()).map((step, index) => ({
      step_number: index + 1,
      instruction: step.instruction,
      timer_seconds: step.timer_seconds || 0,
      image_url: step.image_url,
      image_file: step.image_file,
    })),
    categoryIds: form.selectedCategoryId ? [Number(form.selectedCategoryId)] : [],
  };
}
