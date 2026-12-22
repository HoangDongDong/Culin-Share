import Header from "../components/Header";
import Footer from "../components/Footer";
import { StepDurationFields } from "../components/CookingTimers";
import { RecipeBasics, RecipeSettings } from "../components/RecipeFields";
import { useRecipeForm } from "../hooks/useRecipeForm";

export default function SubmitRecipePage() {
  const {
    form, change, categories, submitting: loading, success, handleSubmit,
    handleCoverFileChange, handleAddStep, handleRemoveStep, handleStepChange, handleStepFileChange, updateStep,
  } = useRecipeForm();
  const { steps, coverImageUrl, coverImagePreview } = form;

  return (
    <div className="bg-surface text-on-surface font-body-md min-h-screen flex flex-col">
      <Header />

      <main className="w-full px-6 sm:px-10 md:px-14 lg:px-20 xl:px-24 py-lg flex-grow">
        {/* Header Section */}
        <div className="mb-xl select-none">
          <h1 className="font-display-lg text-display-lg-mobile md:text-display-lg text-on-background mb-sm font-bold">
            Chia sẻ công thức của bạn
          </h1>
          <p className="font-body-lg text-on-surface-variant max-w-2xl">
            Hòa mình vào cộng đồng yêu bếp, nơi mỗi công thức là một câu chuyện và niềm đam mê được lan tỏa.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-xl">
          {/* Left Column: Primary Content */}
          <div className="lg:col-span-8 space-y-lg">
            <RecipeBasics form={form} change={change} />

            {/* Preparation Steps */}
            <section className="bg-surface-container-lowest p-md md:p-lg rounded-xl shadow-soft border border-outline-variant/10">
              <div className="flex items-center justify-between mb-gutter select-none">
                <h2 className="font-headline-sm text-headline-sm text-on-background font-bold">Các bước thực hiện</h2>
                <button
                  type="button"
                  onClick={handleAddStep}
                  className="flex items-center gap-xs text-primary font-label-md hover:opacity-80 transition-opacity font-bold"
                >
                  <span className="material-symbols-outlined text-[20px] font-bold">add_circle</span>
                  Thêm bước mới
                </button>
              </div>

              <div className="space-y-lg">
                {steps.map((step, idx) => (
                  <div key={idx} className="step-item space-y-sm animate-in fade-in duration-300">
                    <div className="flex items-center justify-between select-none">
                      <div className="flex items-center gap-sm">
                        <div className="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center font-bold text-label-md shadow-sm">
                          {idx + 1}
                        </div>
                        <h3 className="font-label-md text-label-md text-on-background font-bold">Mô tả bước</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveStep(idx)}
                        className="text-on-surface-variant/40 hover:text-error transition-colors p-1"
                        disabled={steps.length <= 1}
                      >
                        <span className="material-symbols-outlined">close</span>
                      </button>
                    </div>

                    <div className="rounded-xl bg-surface-container-low p-3">
                      <p className="text-sm font-bold mb-2">Hẹn giờ bước {idx + 1} (tùy chọn)</p>
                      <StepDurationFields value={step.timer_seconds || 0} onChange={value => handleStepChange(idx, 'timer_seconds', value)} stepNumber={idx + 1} />
                      <p className="text-xs text-secondary mt-2">Để 0 nếu muốn AI tự bổ sung thời gian khi mở công thức.</p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-sm">
                      <div className="md:col-span-2">
                        <textarea
                          rows="3"
                          placeholder="Mô tả chi tiết cách thực hiện bước này..."
                          value={step.instruction}
                          onChange={(e) => handleStepChange(idx, "instruction", e.target.value)}
                          className="w-full h-full px-md py-2.5 bg-surface-container-lowest border border-outline-variant/50 rounded-lg focus:border-primary focus:ring-0 transition-all font-body-md outline-none text-on-surface leading-relaxed"
                          required
                        ></textarea>
                      </div>

                      <div className="md:col-span-1 flex flex-col gap-2">
                        <input
                          className="w-full px-3 py-2 bg-surface-container-lowest border border-outline-variant/50 rounded-lg focus:border-primary focus:ring-0 transition-all font-body-md outline-none text-on-surface"
                          placeholder="Link ảnh minh họa bước"
                          type="text"
                          value={step.image_url}
                          onChange={(e) => {
                            updateStep(idx, { image_url: e.target.value, image_file: null, image_preview: "" });
                          }}
                        />
                        <label className="flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-primary/50 rounded-lg text-primary text-sm font-bold cursor-pointer hover:bg-primary/5 transition-colors">
                          <span className="material-symbols-outlined text-[18px]">upload</span>
                          Tải ảnh bước
                          <input
                            className="hidden"
                            type="file"
                            accept="image/jpeg,image/png,image/gif,image/webp"
                            onChange={(e) => handleStepFileChange(idx, e)}
                          />
                        </label>
                        {(step.image_preview || step.image_url) && (
                          <img
                            src={step.image_preview || step.image_url}
                            alt={`Bước ${idx + 1}`}
                            className="w-full h-24 object-cover rounded-lg border border-outline-variant/20"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right Column: Sidebar & Actions */}
          <div className="lg:col-span-4 space-y-lg select-none">
            {/* Cover Image URL */}
            <section className="bg-surface-container-lowest p-md rounded-xl shadow-soft border border-outline-variant/10">
              <h2 className="font-label-md text-label-md text-on-surface-variant mb-gutter font-bold">Ảnh bìa món ăn</h2>
              <input
                className="w-full px-md py-2.5 bg-surface-container-lowest border border-outline-variant/50 rounded-lg focus:border-primary focus:ring-0 transition-all font-body-md outline-none text-on-surface mb-2"
                placeholder="Dán link ảnh bìa (Unsplash, v.v.)"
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
              {(coverImagePreview || coverImageUrl) && (
                <div className="aspect-[4/3] rounded-lg overflow-hidden border border-outline-variant/20">
                  <img src={coverImagePreview || coverImageUrl} alt="Ảnh bìa xem trước" className="w-full h-full object-cover" />
                </div>
              )}
            </section>

            <RecipeSettings form={form} change={change} categoriesList={categories} />

            {/* Final Actions */}
            <div className="space-y-sm sticky top-[100px]">
              <button
                type="submit"
                disabled={loading || success}
                className={`w-full py-md rounded-lg font-label-md text-lg shadow-soft transition-all font-bold flex items-center justify-center gap-2 ${
                  success ? "bg-tertiary text-white" : "bg-primary text-on-primary hover:bg-primary-container active:scale-95"
                }`}
              >
                {loading ? (
                  <span className="material-symbols-outlined animate-spin text-sm">progress_activity</span>
                ) : success ? (
                  <>
                    <span className="material-symbols-outlined">check_circle</span>
                    Công thức đã đăng!
                  </>
                ) : (
                  "Đăng công thức"
                )}
              </button>

              <button
                type="button"
                className="w-full bg-transparent border border-outline text-outline py-md rounded-lg font-label-md hover:bg-outline/5 transition-all font-bold"
              >
                Lưu bản nháp
              </button>

              <p className="text-center font-label-sm text-label-sm text-on-surface-variant px-md pt-xs leading-relaxed">
                Bằng cách đăng, bạn đồng ý với các Điều khoản cộng đồng của CulinShare.
              </p>
            </div>
          </div>
        </form>
      </main>

      <Footer />
    </div>
  );
}
