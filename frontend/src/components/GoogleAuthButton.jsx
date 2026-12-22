import { useEffect, useEffectEvent, useRef } from "react";

export default function GoogleAuthButton({ register = false, onLogin }) {
  const button = useRef(null);
  const onSuccess = useEffectEvent(onLogin);

  useEffect(() => {
    const element = button.current;
    const script = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    let active = true;
    const render = () => {
      if (!active || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: "960329031361-pbovelgc2lpreue75l8gf89q4ebhku6b.apps.googleusercontent.com",
        callback: response => { if (active) onSuccess(response); },
      });
      window.google.accounts.id.renderButton(element, {
        theme: "outline",
        size: "large",
        width: Math.min(384, element.clientWidth || 280),
        text: register ? "signup_with" : "signin_with",
      });
    };
    if (window.google?.accounts?.id) render();
    else script?.addEventListener("load", render, { once: true });
    return () => {
      active = false;
      script?.removeEventListener("load", render);
      element.replaceChildren();
    };
  }, [register]);

  return <div ref={button} id={register ? "google-register-btn" : "google-login-btn"} className="w-full flex justify-center" />;
}
