'use strict';
// @ts-ignore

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
      /** @type {{ [key: string]: { nom: string, actif: boolean, socketId: string, heure: string, journeeId?: number | null } }} */
      const agentsConnectes = {};
      // Connexion "agent Python" (installé + WebSocket en ligne), sans être lié à un employé précis.
      /** @type {Map<string, { connectedAt: Date }>} */
      const agentsPython = new Map();

      io.on('connection', (socket) => {
        console.log(`🚀 Client connecté : ${socket.id}`);

        // ── Événements existants ───────────────────────────
        socket.on('nouvelle_demande_conge', (data) => {
          console.log(`🏖️ Congé : ${data.employeNom}`);
          socket.broadcast.emit('nouvelle_demande_conge', data);
        });

        socket.on('nouvelle_message', (data) => {
          console.log(`Message du : ${data.employeNom}`);
          socket.broadcast.emit('nouvelle_message', data);
        });

        socket.on('nouvelle_demande_pause', (data) => {
          console.log(`☕ Pause : ${data.employeNom}`);
          socket.broadcast.emit('nouvelle_demande_pause', data);
        });

        // ── Agent Python se connecte ───────────────────────
        socket.on('agent_pret', (data) => {
          console.log(`🟡 Agent prêt : ${data.message || 'en attente du pointage'}`);
          agentsPython.set(socket.id, { connectedAt: new Date() });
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
          const { employeId, employeNom, actif, journeeId } = data;
          if (employeId == null) return;

          const key = String(employeId);
          if (!agentsConnectes[key]) {
            agentsConnectes[key] = {
              nom: employeNom ?? 'Inconnu',
              actif: false,
              socketId: socket.id,
              heure: new Date().toLocaleTimeString(),
              journeeId: journeeId ?? null,
            };
          }

          agentsConnectes[key] = {
            ...agentsConnectes[key],
            nom: employeNom ?? agentsConnectes[key].nom,
            actif: !!actif,
            socketId: socket.id,
            heure: new Date().toLocaleTimeString(),
            journeeId: journeeId ?? agentsConnectes[key].journeeId ?? null,
          };

          console.log(`📡 Agent ${employeNom} → ${actif ? '▶️ Actif' : '⏹️ Inactif'} (journeeId=${journeeId ?? 'n/a'})`);
          io.emit('agent_statut', data);
          io.emit('agent_liste', agentsConnectes);
        });

        socket.on('ping_agent', (data) => {
          const { employeId } = data;

          const key = employeId != null ? String(employeId) : null;
          const agent = key ? agentsConnectes[key] : undefined;

          const installe = agentsPython.size > 0;
          const connecte = agentsPython.size > 0;

          socket.emit('pong_agent', {
            employeId,
            installe,
            connecte,
            actifEmploye: agent?.actif === true,
            journeeId: agent?.journeeId ?? null,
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

        // ── Afficher la console de l'agent ─────────────────
        socket.on('show_console', (data) => {
          io.emit('show_console', data);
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

           // ── Refus de pause (Admin -> Employé) ────────────────
          socket.on('pause_refusee', (data) => {
            console.log(`❌ Pause REFUSÉE → employé ${data.employeId} jusqu'à ${data.dateFin}`);
            io.emit('pause_refusee', data);
          });
          // ── Pause rapide démarrée (sans approbation) ───────────────
            socket.on('pause_rapide_debut', (data) => {
              console.log(`☕ Pause rapide → employé ${data.employeId} (${data.raison}) jusqu'à ${data.dateFin}`);
              io.emit('pause_rapide_debut', data);
            });

         // ────────────── effacer les pauses ────────────────────────
             socket.on('pointage_sortie_nettoyage_pauses', async (data) => {
            const { employeId, journeeId } = data || {};
            console.log(`🗑️ Suppression pauses en attente — employé ${employeId} | journee ${journeeId}`);

            try {
              if (!employeId || !journeeId) {
                console.log(`⚠️ Nettoyage ignoré — employeId/journeeId manquants`);
                io.emit('nettoyer_pauses_employe', { employeId, journeeId });
                return;
              }

              // ✅ Supprimer strictement les pauses "En attente" de CETTE journée
              const pausesASupprimer = await strapi.documents('api::pause.pause').findMany({
                filters: {
                  statut: { $eq: 'En attente' },
                  journee: { id: { $eq: journeeId } },
                }
              });
              console.log(`🔍 ${pausesASupprimer.length} pause(s) à supprimer`);
              // ✅ Étape 4 : Supprimer chaque pause
              for (const pause of pausesASupprimer) {
                await strapi.documents('api::pause.pause').delete({
                  documentId: pause.documentId
                });
                console.log(`   ✅ Pause supprimée — documentId: ${pause.documentId}`);
              }
              // ✅ Étape 5 : Notifier Angular
              io.emit('nettoyer_pauses_employe', { employeId, journeeId, deleted: pausesASupprimer.length });
              console.log(`✅ Nettoyage terminé — ${pausesASupprimer.length} pause(s) supprimée(s)`);

            } catch (error) {
              console.error('❌ Erreur suppression pauses:', error);
            }
          });
        // ── Déconnexion ────────────────────────────────────
        socket.on('disconnect', () => {
          // Si c'était un agent Python, on retire son "présence" globale.
          if (agentsPython.has(socket.id)) {
            agentsPython.delete(socket.id);
          }

          for (const [empId, agent] of Object.entries(agentsConnectes)) {
            if (agent.socketId === socket.id) {
              agentsConnectes[empId].actif = false;
              agentsConnectes[empId].journeeId = null;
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
