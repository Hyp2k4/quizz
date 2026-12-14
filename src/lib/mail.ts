import nodemailer from 'nodemailer';
import { Resend } from 'resend';

const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
    },
});

export const sendEmail = async ({ to, subject, html }: { to: string, subject: string, html: string }) => {
    try {
        const info = await transporter.sendMail({
            from: `"Monkey Quizzes" <${process.env.SMTP_USER}>`,
            to,
            subject,
            html,
        });
        console.log("Message sent: %s", info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error("Error sending email:", error);
        return { success: false, error };
    }
};

export const sendPaymentRequestEmail = async ({
    userName,
    userEmail,
    packageLabel,
    amount,
    coins,
    transferReference,
    requestId,
}: {
    userName: string;
    userEmail: string;
    packageLabel: string;
    amount: number;
    coins: number;
    transferReference: string;
    requestId: string;
}) => {
    const recipient = process.env.ADMIN_NOTIFICATION_EMAIL?.trim();
    if (!recipient) return { success: false, error: "ADMIN_NOTIFICATION_EMAIL_NOT_CONFIGURED" };

    const subject = `[Monkey Quizzes] Yêu cầu thanh toán mới - ${transferReference}`;
    const html = `
        <div style="font-family:sans-serif;padding:20px;color:#333">
            <h2 style="color:#2563eb">Yêu cầu thanh toán mới</h2>
            <p><strong>${userName}</strong>${userEmail ? ` (${userEmail})` : ""} đã gửi yêu cầu thanh toán.</p>
            <ul>
                <li>Gói: <strong>${packageLabel}</strong></li>
                <li>Số tiền: <strong>${amount.toLocaleString("vi-VN")}đ</strong></li>
                <li>Monkoins: <strong>${coins.toLocaleString("vi-VN")}</strong></li>
                <li>Mã chuyển khoản: <strong>${transferReference}</strong></li>
                <li>Mã yêu cầu: <strong>${requestId}</strong></li>
            </ul>
            <p>Vui lòng đăng nhập trang quản trị để đối soát giao dịch trước khi duyệt.</p>
        </div>
    `;

    if (process.env.RESEND_API_KEY) {
        const resend = new Resend(process.env.RESEND_API_KEY);
        const { data, error } = await resend.emails.send({
            from: 'Monkey Quizzes <onboarding@resend.dev>',
            to: recipient,
            subject,
            html,
        });
        if (error) {
            console.error("Could not send payment request email:", error);
            return { success: false, error };
        }
        return { success: true, messageId: data?.id };
    }

    return sendEmail({ to: recipient, subject, html });
};
