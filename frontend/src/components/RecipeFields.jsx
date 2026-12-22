export function RecipeBasics({ form, change, editing = false }) {
  const { title, description, ingredients } = form;
  const handleAddIngredient = () => change({ ingredients: [...ingredients, { quantity: "", name: "" }] });
  const handleIngredientChange = (index, field, value) => {
    change({ ingredients: ingredients.map((item, i) => i === index ? { ...item, [field]: value } : item) });
  };
  const handleRemoveIngredient = index => {
    if (ingredients.length > 1) change({ ingredients: ingredients.filter((_, i) => i !== index) });
  };

  return (
    <>
      {/* Basic Info Card */}
      <section className="bg-surface-container-lowest p-md md:p-lg rounded-xl shadow-soft border border-outline-variant/10">
        <div className="space-y-gutter">
          <div>
            <label className="block font-label-md text-label-md text-on-surface-variant mb-xs font-bold">
              {editing ? "Tiêu đề công thức" : "Tên món ăn"}
            </label>
            <input
              className="w-full px-md py-2.5 bg-surface-container-lowest border border-outline-variant/50 rounded-lg focus:border-primary focus:ring-0 transition-all font-body-md outline-none text-on-surface"
              placeholder="Ví dụ: Phở bò truyền thống"
              type="text"
              value={title}
              onChange={(e) => change({ title: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block font-label-md text-label-md text-on-surface-variant mb-xs font-bold">
              Mô tả ngắn
            </label>
            <textarea
              className="w-full px-md py-2.5 bg-surface-container-lowest border border-outline-variant/50 rounded-lg focus:border-primary focus:ring-0 transition-all font-body-md outline-none text-on-surface leading-relaxed"
              placeholder="Chia sẻ một chút về nguồn gốc hoặc hương vị đặc biệt của món ăn này..."
              rows={editing ? 4 : 3}
              value={description}
              onChange={(e) => change({ description: e.target.value })}
              required
            ></textarea>
          </div>
        </div>
      </section>

      {/* Ingredients Section */}
      <section className="bg-surface-container-lowest p-md md:p-lg rounded-xl shadow-soft border border-outline-variant/10">
        <div className="flex items-center justify-between mb-gutter select-none">
          <h2 className="font-headline-sm text-headline-sm text-on-background font-bold">Nguyên liệu</h2>
          <button
            type="button"
            onClick={handleAddIngredient}
            className="flex items-center gap-xs text-primary font-label-md hover:opacity-80 transition-opacity font-bold"
          >
            <span className="material-symbols-outlined text-[20px] font-bold">add_circle</span>
            Thêm nguyên liệu
          </button>
        </div>
        <div className="space-y-sm">
          {ingredients.map((ing, idx) => (
            <div key={idx} className="mobile-ingredient-row grid grid-cols-12 gap-sm items-center group animate-in fade-in duration-200">
              <input
                className="col-span-4 px-md py-2.5 bg-surface-container-lowest border border-outline-variant/50 rounded-lg focus:border-primary focus:ring-0 transition-all font-body-md outline-none text-on-surface"
                placeholder="Định lượng (vd: 500g)"
                type="text"
                value={ing.quantity}
                onChange={(e) => handleIngredientChange(idx, "quantity", e.target.value)}
                required
              />
              <input
                className="col-span-7 px-md py-2.5 bg-surface-container-lowest border border-outline-variant/50 rounded-lg focus:border-primary focus:ring-0 transition-all font-body-md outline-none text-on-surface"
                placeholder="Tên nguyên liệu (vd: Thịt bò)"
                type="text"
                value={ing.name}
                onChange={(e) => handleIngredientChange(idx, "name", e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => handleRemoveIngredient(idx)}
                className="col-span-1 text-on-surface-variant/40 hover:text-error transition-colors p-1 flex justify-center disabled:opacity-30"
                disabled={ingredients.length <= 1}
              >
                <span className="material-symbols-outlined">delete</span>
              </button>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

export function RecipeSettings({ form, change, categoriesList, editing = false }) {
  const { prepTime, cookTime, servings, calories, difficulty, selectedCategoryId } = form;
  return (
    <>
      {/* Stats Card */}
      <section className="bg-surface-container-lowest p-md rounded-xl shadow-soft border border-outline-variant/10">
        <h2 className="font-label-md text-label-md text-on-surface-variant mb-gutter font-bold">Thông số chi tiết</h2>
        <div className="space-y-sm">
          <div>
            <label className="block text-xs font-bold text-on-surface-variant mb-1">Chuẩn bị (phút)</label>
            <input
              type="number"
              min={editing ? 0 : undefined}
              required={editing}
              value={prepTime}
              onChange={(e) => change({ prepTime: e.target.value })}
              className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant/50 rounded-lg focus:border-primary focus:ring-0 text-on-surface outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-on-surface-variant mb-1">Chế biến (phút)</label>
            <input
              type="number"
              min={editing ? 0 : undefined}
              required={editing}
              value={cookTime}
              onChange={(e) => change({ cookTime: e.target.value })}
              className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant/50 rounded-lg focus:border-primary focus:ring-0 text-on-surface outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-on-surface-variant mb-1">Khẩu phần (người)</label>
            <input
              type="number"
              min={editing ? 1 : undefined}
              required={editing}
              value={servings}
              onChange={(e) => change({ servings: e.target.value })}
              className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant/50 rounded-lg focus:border-primary focus:ring-0 text-on-surface outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-on-surface-variant mb-1">Calories (kcal)</label>
            <input
              type="number"
              min={editing ? 0 : undefined}
              required={editing}
              value={calories}
              onChange={(e) => change({ calories: e.target.value })}
              className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant/50 rounded-lg focus:border-primary focus:ring-0 text-on-surface outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-on-surface-variant mb-1">Độ khó</label>
            <select
              value={difficulty}
              onChange={(e) => change({ difficulty: e.target.value })}
              className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant/50 rounded-lg focus:border-primary focus:ring-0 text-on-surface outline-none"
            >
              <option value="dễ">Dễ</option>
              <option value="trung bình">Trung bình</option>
              <option value="khó">Khó</option>
            </select>
          </div>
        </div>
      </section>

      {/* Categories & Tags */}
      <section className="bg-surface-container-lowest p-md rounded-xl shadow-soft border border-outline-variant/10">
        <h2 className="font-label-md text-label-md text-on-surface-variant mb-sm font-bold">Phân loại & Danh mục</h2>
        <div className="space-y-sm">
          <select
            required={editing}
            value={selectedCategoryId}
            onChange={(e) => change({ selectedCategoryId: e.target.value })}
            className="w-full px-md py-2.5 bg-surface-container-lowest border border-outline-variant/50 rounded-lg focus:border-primary focus:ring-0 transition-all font-body-md outline-none text-on-surface"
          >
            <option value="">Chọn danh mục</option>
            {categoriesList.map(cat => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>
        </div>
      </section>
    </>
  );
}
