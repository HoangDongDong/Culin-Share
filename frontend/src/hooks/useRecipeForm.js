import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getCategoriesApi } from "../services/categoryApi";
import { createRecipeApi, getRecipeByIdApi, updateRecipeApi } from "../services/recipeApi";
import { emptyStep, recipeFormValues, recipePayload } from "../services/recipeForm.mjs";

export function useRecipeForm(id) {
  const navigate = useNavigate();
  const [form, setForm] = useState(() => recipeFormValues());
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(Boolean(id));
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const previews = useRef(new Set());

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [list, recipe] = await Promise.all([getCategoriesApi(), id ? getRecipeByIdApi(id) : null]);
        if (!active) return;
        setCategories(list);
        // Keep any text entered while categories were loading.
        if (id) setForm(recipeFormValues(recipe, list));
        else setForm(current => ({ ...current, selectedCategoryId: list[0]?.id ?? "" }));
      } catch (error) {
        if (!active) return;
        console.error(error);
        if (id) {
          alert("Không thể tải thông tin công thức nấu ăn này.");
          navigate("/");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [id, navigate]);

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => navigate(id ? "/recipe/" + id : "/"), 2000);
    return () => clearTimeout(timer);
  }, [id, navigate, success]);

  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, []);

  const change = fields => setForm(current => ({ ...current, ...fields }));
  const preview = file => {
    const url = URL.createObjectURL(file);
    previews.current.add(url);
    return url;
  };
  const handleCoverFileChange = event => {
    const file = event.target.files?.[0];
    if (file) change({ coverImageFile: file, coverImagePreview: preview(file) });
  };
  const updateStep = (index, fields) => setForm(current => ({
    ...current,
    steps: current.steps.map((step, i) => i === index ? { ...step, ...fields } : step),
  }));
  const handleStepChange = (index, field, value) => updateStep(index, { [field]: value });
  const handleStepFileChange = (index, event) => {
    const file = event.target.files?.[0];
    if (file) updateStep(index, { image_file: file, image_preview: preview(file) });
  };
  const handleAddStep = () => change({ steps: [...form.steps, emptyStep()] });
  const handleRemoveStep = index => {
    if (form.steps.length > 1) change({ steps: form.steps.filter((_, i) => i !== index) });
  };

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting || success) return;
    const token = localStorage.getItem("token");
    if (!token || token === "null" || token === "undefined") {
      navigate("/login");
      return;
    }
    setSubmitting(true);
    try {
      const payload = recipePayload(form);
      if (id) await updateRecipeApi(id, payload);
      else await createRecipeApi(payload);
      setSuccess(true);
    } catch (error) {
      alert(error.message || (id ? "Lỗi khi cập nhật công thức" : "Lỗi khi đăng công thức nấu ăn"));
    } finally {
      setSubmitting(false);
    }
  }

  return {
    form, change, categories, loading, submitting, success, handleSubmit, handleCoverFileChange,
    handleAddStep, handleRemoveStep, handleStepChange, handleStepFileChange, updateStep,
  };
}
