module.exports = {
  routes: [

    // 📍 Get employees with positions
    {
      method: 'GET',
      path: '/employes/localisations',
      handler: 'employe.getLocalisations',
      config: {
        auth: false,
        policies: [],
        middlewares: [],
      },
    },

    // 🔥 Update employee GPS position
    {
      method: 'PUT',
      path: '/employes/:id/position',
      handler: 'employe.updatePosition',
      config: {
        auth: false,
        policies: [],
        middlewares: [],
      },
    },

  ],
};