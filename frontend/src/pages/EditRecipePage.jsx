import Header from "../components/Header";
import Footer from "../components/Footer";
import { StepDurationFields } from "../components/CookingTimers";
import { RecipeBasics, RecipeSettings } from "../components/RecipeFields";
import { useRecipeForm } from "../hooks/useRecipeForm";
import { useParams } from "react-router-dom";
import { getImageUrl } from "../services/api";

export default function EditRecipePage() {
  const { id } = useParams();
  return <EditRecipe key={id} id={id} />;
}

function EditRecipe({ id }) {
  const {
    form, change, categories, loading, submitting, success: showToast, handleSubmit,
    handleCoverFileChange, handleAddStep, handleRemoveStep, handleStepChange, handleStepFileChange, updateStep,
  } = useRecipeForm(id);
  const { steps, coverImageUrl, coverImagePreview } = form;

  if (loading) {
    return (
      <div className="bg-surface text-on-surface font-body-md min-h-screen flex flex-col">
        <Header />
        <div className="flex-grow flex flex-col items-center justify-center py-20">
          <span className="material-symbols-outlined text-5xl text-primary animate-spin">progress_activity</span>
          <p className="mt-4 text-on-surface-variant font-label-md">Đang tải dữ liệu công thức...</p>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="bg-background font-body-md text-on-background min-h-screen flex flex-col">
      <Header />

      {/* Success Toast */}
      {showToast && (
        <div className="fixed top-20 right-8 z-[100] animate-in fade-in slide-in-from-right-10 duration-300">
          <div className="bg-tertiary-container text-on-tertiary-container px-md py-sm rounded-xl shadow-soft flex items-center gap-sm border border-tertiary font-label-md font-bold">
            <span className="material-symbols-outlined font-bold">check_circle</span>
            <span>Cập nhật công thức thành công!</span>
          </div>
        </div>
      )}

      <main className="w-full px-6 sm:px-10 md:px-14 lg:px-20 xl:px-24 py-lg flex-grow">
        {/* Header Section */}
        <form onSubmit={handleSubmit}>
          <div className="mb-lg flex flex-col md:flex-row md:items-end justify-between gap-md">
            <div>
              <nav className="flex items-center gap-xs text-on-surface-variant mb-xs select-none">
                <span className="text-label-sm font-label-sm">My Recipes</span>
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                <span className="text-label-sm font-label-sm">Edit</span>
              </nav>
              <h1 className="font-headline-md text-headline-md text-on-surface font-bold">Chỉnh sửa công thức</h1>
            </div>
            <div className="flex gap-sm select-none">
              <button
                type="button"
                onClick={() => window.history.back()}
                className="px-md py-sm rounded-lg border border-outline text-on-surface-variant font-label-md hover:bg-surface-container-low transition-all font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting || showToast}
                className="bg-primary text-on-primary px-md py-sm rounded-lg font-label-md shadow-soft hover:brightness-110 active:scale-95 transition-all flex items-center gap-sm font-bold cursor-pointer disabled:opacity-80"
              >
                <span>Cập nhật bài viết</span>
                {submitting && (
                  <span className="animate-spin material-symbols-outlined text-sm">progress_activity</span>
                )}
              </button>
            </div>
          </div>

          {/* Form Layout: Asymmetric Two-Column */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
            {/* Left Column: Main Details */}
            <div className="lg:col-span-8 space-y-lg">
              <RecipeBasics form={form} change={change} editing />

              {/* Steps Section */}
              <section className="bg-surface-container-lowest p-md md:p-lg rounded-xl shadow-soft border border-surface-variant">
                <div className="flex justify-between items-center mb-md select-none">
                  <h2 className="font-headline-sm text-headline-sm font-bold">Các bước thực hiện</h2>
                  <button
                    type="button"
                    onClick={handleAddStep}
                    className="text-primary font-label-md flex items-center gap-xs font-bold hover:opacity-85"
                  >
                    <span className="material-symbols-outlined text-[20px] font-bold">add_circle</span> Thêm bước mới
                  </button>
                </div>
                <div className="space-y-lg">
                  {steps.map((step, idx) => (
                    <div key={idx} className="relative pl-sm border-b border-outline-variant/10 pb-lg last:border-b-0 last:pb-0 animate-in fade-in duration-300">
                      <div className="flex items-start gap-md">
                        <div className="bg-secondary-container text-on-secondary-container w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0 select-none shadow-sm">
                          {idx + 1}
                        </div>
                        <div className="flex-grow space-y-sm">
                          <textarea
                            className="w-full bg-white border border-outline-variant rounded-lg p-sm focus:ring-2 focus:ring-primary outline-none text-on-surface leading-relaxed"
                            placeholder="Mô tả chi tiết bước này..."
                            rows="3"
                            value={step.instruction}
                            onChange={(e) => handleStepChange(idx, "instruction", e.target.value)}
                            required
                          ></textarea>

                          <div className="rounded-xl bg-surface-container-low p-3">
                            <p className="text-sm font-bold mb-2">Hẹn giờ bước {idx + 1} (tùy chọn)</p>
                            <StepDurationFields value={step.timer_seconds || 0} onChange={value => handleStepChange(idx, 'timer_seconds', value)} stepNumber={idx + 1} />
                            <p className="text-xs text-secondary mt-2">Để 0 nếu muốn AI tự bổ sung thời gian khi mở công thức.</p>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-sm items-end">
                            <div className="flex flex-col gap-1">
                              <label className="text-xs font-bold text-on-surface-variant">Link ảnh minh họa bước (Tùy chọn)</label>
                              <input
                                className="w-full px-3 py-1.5 bg-white border border-outline-variant rounded-lg focus:ring-1 focus:ring-primary outline-none text-on-surface text-sm"
                                placeholder="Dán link ảnh bước..."
                                type="text"
                                value={step.image_url}
                                onChange={(e) => {
                                  updateStep(idx, { image_url: e.target.value, image_file: null, image_preview: "" });
                                }}
                              />
                              <label className="mt-2 flex items-center justify-center gap-2 px-3 py-1.5 border border-dashed border-primary/50 rounded-lg text-primary text-sm font-bold cursor-pointer hover:bg-primary/5 transition-colors">
                                <span className="material-symbols-outlined text-[18px]">upload</span>
                                Tải ảnh bước
                                <input
                                  className="hidden"
                                  type="file"
                                  accept="image/jpeg,image/png,image/gif,image/webp"
                                  onChange={(e) => handleStepFileChange(idx, e)}
                                />
                              </label>
                            </div>

                            <div className="flex items-center gap-sm justify-between">
                              {(step.image_preview || step.image_url) ? (
                                <div className="w-32 h-20 bg-surface-container-low border border-outline-variant rounded flex items-center justify-center overflow-hidden group select-none">
                                  <img
                                    alt={`Bước ${idx + 1}`}
                                    className="object-cover w-full h-full group-hover:scale-110 transition-transform"
                                    src={step.image_preview || getImageUrl(step.image_url)}
                                    onError={(e) => {
                                      e.target.onerror = null;
                                      e.target.src = "https://images.unsplash.com/photo-1596797038530-2c107229654b";
                                    }}
                                  />
                                </div>
                              ) : (
                                <div className="w-32 h-20 border-2 border-dashed border-outline-variant rounded flex flex-col items-center justify-center text-on-surface-variant select-none">
                                  <span className="material-symbols-outlined text-sm">add_a_photo</span>
                                  <span className="text-[10px] font-label-sm">Chưa có ảnh</span>
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={() => handleRemoveStep(idx)}
                                disabled={steps.length <= 1}
                                className="text-on-surface-variant hover:text-error transition-colors p-1 disabled:opacity-30 select-none"
                              >
                                <span className="material-symbols-outlined">delete</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Right Column: Sidebar Settings */}
            <div className="lg:col-span-4 space-y-lg sticky top-24">
              {/* Cover Image */}
              <section className="bg-surface-container-lowest p-md rounded-xl shadow-soft border border-surface-variant overflow-hidden">
                <label className="font-label-md text-on-surface-variant mb-sm block font-bold">Ảnh bìa công thức</label>

                <input
                  className="w-full bg-white border border-outline-variant rounded-lg p-sm focus:ring-1 focus:ring-primary outline-none text-on-surface mb-3 text-sm"
                  placeholder="Dán link ảnh bìa mới..."
                  type="text"
                  value={coverImageUrl}
                  onChange={(e) => {
                    change({ coverImageUrl: e.target.value, coverImageFile: null, coverImagePreview: "" });
                  }}
                />
                <label className="mb-3 flex items-center justify-center gap-2 px-md py-2.5 border border-dashed border-primary/50 rounded-lg text-primary font-label-md font-bold cursor-pointer hover:bg-primary/5 transition-colors">
                  <span className="material-symbols-outlined">upload</span>
                  Tải ảnh từ máy
                  <input
                    className="hidden"
                    type="file"
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    onChange={handleCoverFileChange}
                  />
                </label>

                <div className="relative aspect-[4/3] rounded-lg overflow-hidden group select-none shadow-sm border border-outline-variant/10 bg-surface-container">
                  <img
                    alt={form.title || "Cover"}
                    className="w-full h-full object-cover"
                    src={coverImagePreview || getImageUrl(coverImageUrl) || "https://images.unsplash.com/photo-1596797038530-2c107229654b"}
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = "https://images.unsplash.com/photo-1596797038530-2c107229654b";
                    }}
                  />
                </div>
              </section>

              <RecipeSettings form={form} change={change} categoriesList={categories} editing />
            </div>
          </div>

          {/* Mobile Bottom Bar Actions */}
          <div className="fixed bottom-0 left-0 right-0 bg-white p-md border-t border-outline-variant md:hidden z-40 flex gap-sm select-none">
            <button
              type="button"
              onClick={() => window.history.back()}
              className="flex-1 py-sm rounded-lg border border-outline text-on-surface-variant font-label-md font-bold"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || showToast}
              className="flex-[2] bg-primary text-on-primary py-sm rounded-lg font-label-md font-bold disabled:opacity-80"
            >
              {submitting ? "Đang cập nhật..." : "Cập nhật"}
            </button>
          </div>
        </form>
      </main>

      <Footer />
    </div>
  );
}
