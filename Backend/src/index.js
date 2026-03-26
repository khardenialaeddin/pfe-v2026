'use strict';

const { Server } = require('socket.io');

module.exports = {
  register(/* { strapi } */) { },

  bootstrap({ strapi }) {
    process.nextTick(() => {
      const io = new Server(strapi.server.httpServer, {
        cors: {
          origin: ['http://localhost:4200', 'http://localhost:4201'],
          methods: ['GET', 'POST'],
        },
      });

      // ─── Stockage agents connectés ──────────────────────
      /** @type {{ [key: string]: { nom: string, actif: boolean, socketId: string, heure: string } }} */
      const agentsConnectes = {};

      io.on('connection', (socket) => {
        console.log(`🚀 Client connecté : ${socket.id}`);

        // ── Événements existants ───────────────────────────
        socket.on('nouvelle_demande_conge', (data) => {
          console.log(`🏖️ Congé : ${data.employeNom}`);
          socket.broadcast.emit('nouvelle_demande_conge', data);
        });

        socket.on('nouvelle_demande_pause', (data) => {
          console.log(`☕ Pause : ${data.employeNom}`);
          socket.broadcast.emit('nouvelle_demande_pause', data);
        });

        // ── Agent Python se connecte ───────────────────────
        socket.on('agent_pret', (data) => {
          console.log(`🟡 Agent prêt : ${data.message || 'en attente du pointage'}`);
          io.emit('agent_pret', data);
        });

        socket.on('agent_connecte', (data) => {
          const { employeId, employeNom, actif } = data;
          agentsConnectes[employeId] = {
            nom     : employeNom,
            actif   : actif,
            socketId: socket.id,
            heure   : new Date().toLocaleTimeString()
          };
          console.log(`🤖 Agent connecté : ${employeNom} (ID: ${employeId})`);
          io.emit('agent_liste', agentsConnectes);
        });

        // ── Statut agent (démarré/arrêté) ──────────────────
        socket.on('agent_statut', (data) => {
          const { employeId, actif } = data;
          if (agentsConnectes[employeId]) {
            agentsConnectes[employeId].actif = actif;
          }
          console.log(`📡 Agent ${data.employeNom} → ${actif ? '▶️ Actif' : '⏹️ Inactif'}`);
          io.emit('agent_statut', data);
          io.emit('agent_liste', agentsConnectes);
        });

          socket.on('ping_agent', (data) => {
          const { employeId } = data;
          const agent = agentsConnectes[employeId];
          socket.emit('pong_agent', {
            employeId,
            actif : agent?.actif === true,
            heure : new Date().toLocaleTimeString()
          });
        });

        // ── Capture prise par l'agent ──────────────────────
        socket.on('capture_prise', (data) => {
          console.log(`📸 Capture : ${data.employeNom} — ${data.tauxSimilarite}%`);
          io.emit('capture_prise', data);
        });

        // ── Capture refusée ────────────────────────────────
        socket.on('capture_refusee', (data) => {
          io.emit('capture_refusee', data);
        });

        // ── Activité souris ────────────────────────────────
        socket.on('activite_souris', (data) => {
          io.emit('activite_souris', data);
        });

        // ── Nouvelle alerte ────────────────────────────────
        socket.on('nouvelle_alerte', (data) => {
          console.log(`🚨 Alerte : [${data.type}] ${data.message}`);
          io.emit('nouvelle_alerte', data);
        });

        // ── Admin demande capture manuelle ─────────────────
        socket.on('demande_capture', (data) => {
          console.log(`📸 Demande capture → employé ${data.employeId}`);
          io.emit('demande_capture', data);
        });

        // ── Pointage arrivée → démarrer agent ─────────────
        socket.on('demarrer_agent', (data) => {
          console.log(`▶️ Démarrer agent → employé ${data.employeId}`);
          io.emit('demarrer_agent', data);
        });

        // ── Pointage sortie → arrêter agent ───────────────
        socket.on('arreter_agent', (data) => {
          console.log(`⏹️ Arrêter agent → employé ${data.employeId}`);
          io.emit('arreter_agent', data);
        });

       // ── Pause début ────────────────────────────────────────────
        socket.on('pause_debut', (data) => {
            console.log(`☕ Pause début → employé ${data.employeId}`);
            io.emit('pause_debut', data);
        });

        // ── Pause fin ──────────────────────────────────────────────
        socket.on('pause_fin', (data) => {
            console.log(`▶️ Pause fin → employé ${data.employeId}`);
            io.emit('pause_fin', data);
        });

        // ── Approbation de pause (Admin -> Employé) ────────────────
          socket.on('pause_approuvee', (data) => {
            console.log(`✅ Pause APPROUVÉE → employé ${data.employeId} jusqu'à ${data.dateFin}`);
            io.emit('pause_approuvee', data);
          });

          // Dans ton fichier socket (Strapi)
              socket.on('pointage_sortie_nettoyage_pauses', async (data) => {
                const { employeId } = data;
                console.log(`🗑️ Suppression définitive des pauses pour l'employé ${employeId}`);

                try {
                  // 1. On cherche toutes les pauses en attente liées à cet employé via sa journée active
                  const pausesASupprimer = await strapi.documents('api::pause.pause').findMany({
                    filters: {
                      statut: 'En attente',
                      journee: {
                        employe: { id: employeId },
                        dateFin: { $null: true } // Uniquement pour la session qui vient de se fermer
                      }
                    }
                  });
                  for (const pause of pausesASupprimer) {
                    await strapi.documents('api::pause.pause').delete({
                      documentId: pause.documentId
                    });
                  }
                  io.emit('nettoyer_pauses_employe', { employeId });
                  
                } catch (error) {
                  console.error('❌ Erreur lors de la suppression des pauses:', error);
                }
          });
        // ── Déconnexion ────────────────────────────────────
        socket.on('disconnect', () => {
          for (const [empId, agent] of Object.entries(agentsConnectes)) {
            if (agent.socketId === socket.id) {
              agentsConnectes[empId].actif = false;
              console.log(`❌ Agent déconnecté : ${agent.nom}`);
              io.emit('agent_liste', agentsConnectes);
              break;
            }
          }
          console.log(`❌ Client déconnecté : ${socket.id}`);
        });
      });

      strapi.io = io;
    });
  },
};
