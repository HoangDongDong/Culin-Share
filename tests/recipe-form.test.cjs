const { test } = require('node:test');
const assert = require('node:assert/strict');
const model = import('../frontend/src/services/recipeForm.mjs');

test('creation starts with independent fields and the first available category', async () => {
  const { recipeFormValues } = await model;
  const left = recipeFormValues(null, [{ id: 7 }]);
  const right = recipeFormValues();
  left.steps[0].instruction = 'Trộn đều';
  left.ingredients[0].name = 'Muối';
  assert.equal(right.steps[0].instruction, '');
  assert.equal(right.ingredients[0].name, '');
  assert.equal(left.selectedCategoryId, 7);
  assert.equal(right.selectedCategoryId, '');
  assert.equal(left.prepTime, 15);
  assert.equal(left.cookTime, 15);
});

test('editing preserves recipe-specific categories, original image, timers and zero values', async () => {
  const { recipeFormValues, recipePayload } = await model;
  const recipe = {
    title: 'Trứng hấp', categories: [{ id: 42 }], prep_time_minutes: 0, cookTimeMinutes: 7,
    calories: 0, coverImageUrl: '/cover.jpg',
    steps: [{ instruction: 'Hấp', timer_seconds: '420', image_url: '/step.jpg' }],
    ingredients: [{ name: 'Trứng', quantity: 2, unit: 'quả' }],
  };
  const payload = recipePayload(recipeFormValues(recipe, [{ id: 1 }]));
  assert.deepEqual(payload.categoryIds, [42]);
  assert.equal(payload.prep_time_minutes, 0);
  assert.equal(payload.cook_time_minutes, 7);
  assert.equal(payload.calories, 0);
  assert.equal(payload.cover_image_url, '/cover.jpg');
  assert.deepEqual(payload.steps[0], {
    step_number: 1, instruction: 'Hấp', timer_seconds: 420, image_url: '/step.jpg', image_file: null,
  });
  assert.deepEqual(payload.ingredients, [{ name: 'Trứng', quantity: '2', unit: 'quả' }]);
});

test('ingredient parsing accepts units, decimals and free text and removes empty entries', async () => {
  const { recipeFormValues, recipePayload } = await model;
  const form = recipeFormValues();
  form.ingredients = [
    { name: ' Bột ', quantity: '250g' }, { name: 'Dầu', quantity: '1.5 thìa' },
    { name: 'Tiêu', quantity: ' vừa đủ ' }, { name: '   ', quantity: '3' },
  ];
  assert.deepEqual(recipePayload(form).ingredients, [
    { name: 'Bột', quantity: '250', unit: 'g' }, { name: 'Dầu', quantity: '1.5', unit: 'thìa' },
    { name: 'Tiêu', quantity: 'vừa đủ', unit: '' },
  ]);
});

test('renumbering non-empty steps preserves the image file and omits its browser preview', async () => {
  const { recipeFormValues, recipePayload, emptyStep } = await model;
  const form = recipeFormValues();
  const file = { name: 'step.png' };
  form.steps.push({ ...emptyStep(), instruction: 'Đun nước' });
  form.steps.push({ ...emptyStep(), instruction: 'Pha trà', image_file: file, image_preview: 'blob:preview' });
  form.selectedCategoryId = '9';
  const payload = recipePayload(form);
  assert.deepEqual(payload.steps.map(step => step.step_number), [1, 2]);
  assert.equal(payload.steps[1].image_file, file);
  assert.equal('image_preview' in payload.steps[1], false);
  assert.deepEqual(payload.categoryIds, [9]);
  assert.equal(form.steps.length, 3);
});
