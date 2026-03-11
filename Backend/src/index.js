'use strict';

const { Server } = require('socket.io');

module.exports = {
  /**
   * S'exécute avant le démarrage de l'application.
   */
  register(/* { strapi } */) { },

  /**
   * S'exécute après le démarrage de l'application.
   */
  bootstrap({ strapi }) {
    process.nextTick(() => {
      const io = new Server(strapi.server.httpServer, {
        cors: {
          origin: 'http://localhost:4200',
          methods: ['GET', 'POST'],
        },
      });

      io.on('connection', (socket) => {
        console.log(`🚀 WebSocket IOWatch connecté : ${socket.id}`);

        socket.on('nouvelle_demande_conge', (data) => {
          console.log(`Notification reçue pour : ${data.employeNom}`);
          socket.broadcast.emit('nouvelle_demande_conge', data);
        });

         socket.on('nouvelle_demande_pause', (data) => {
          console.log(`Notification reçue pour : ${data.employeNom}`);
          socket.broadcast.emit('nouvelle_demande_pause', data);
        });

        socket.on('disconnect', () => {
          console.log('Utilisateur déconnecté des WebSockets');
        });
      });

      strapi.io = io;
    });
  },
};