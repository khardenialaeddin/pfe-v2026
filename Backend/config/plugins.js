module.exports = ({ env }) => ({
  // 📧 EMAIL (SMTP configuration)
  email: {
    config: {
      provider: 'nodemailer',
      providerOptions: {
        host: env('SMTP_HOST', 'smtp.gmail.com'),
        port: env.int('SMTP_PORT', 587),
        secure: false, // true إذا تستعمل port 465
        auth: {
          user: env('khardeniala9@gmail.com'),
          pass: env('khua etmp oeep alcv'), // App Password (Gmail)
        },
      },
      settings: {
        defaultFrom: env('khardeniala9@gmail.com'),
        defaultReplyTo: env('khardeniala9@gmail.com'),
      },
    },
  },

  // 🔐 USERS & PERMISSIONS plugin
  'users-permissions': {
    config: {
      jwt: {
        expiresIn: '7d',
      },
    },
  },
});