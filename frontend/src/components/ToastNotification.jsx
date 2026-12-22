import { Toaster } from 'react-hot-toast';

/**
 * Component Toaster container – đặt 1 lần trong App
 */
const ToastNotification = () => {
    return (
        <Toaster
            position="top-right"
            toastOptions={{
                duration: 5000,
                style: {
                    background: 'transparent',
                    boxShadow: 'none',
                    padding: 0,
                },
            }}
            containerStyle={{
                top: 80,
                right: 16,
            }}
        />
    );
};

export default ToastNotification;
