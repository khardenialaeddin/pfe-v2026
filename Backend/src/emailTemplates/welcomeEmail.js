module.exports = (user) => {
  const username = user?.username || 'Utilisateur';
  const email = user?.email || '';
  const avatar = user?.avatar || 'https://i.imgur.com/6VBx3io.png';

  return `
  <div style="font-family:Arial; background:#f4f6fb; padding:30px;">

    <div style="max-width:600px; margin:auto; background:white; border-radius:12px; overflow:hidden;">

      <!-- HEADER -->
      <div style="background:#4f46e5; color:white; padding:20px; text-align:center;">
        <h2>Bienvenue sur notre plateforme 🚀</h2>
      </div>

      <!-- BODY -->
      <div style="padding:25px; text-align:center;">

        <img src="${avatar}" width="80" style="border-radius:50%;" />

        <h3>Bonjour ${username} 👋</h3>

        <p>Ton compte a été créé avec succès 🎉</p>

        <p><b>Email:</b> ${email}</p>

        <!-- BUTTON (important upgrade) -->
        <a href="#" style="
          display:inline-block;
          margin-top:15px;
          padding:10px 20px;
          background:#4f46e5;
          color:white;
          text-decoration:none;
          border-radius:6px;
        ">
          Accéder à mon compte
        </a>

      </div>

      <!-- FOOTER -->
      <div style="background:#111827; color:white; padding:15px; text-align:center; font-size:12px;">
        <p>© 2026 My App - All rights reserved</p>
      </div>

    </div>
  </div>
  `;
};