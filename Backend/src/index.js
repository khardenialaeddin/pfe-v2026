'use strict';
// @ts-nocheck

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

      /** @type {Record<string, {nom:string, actif:boolean, en_pause:boolean, socketId:string, heure:string, journeeId:number|null}>} */
      const agentsConnectes = Object.create(null);

      /** @type {Map<string, {connectedAt:Date, employeId:string|null}>} */
      const agentsPython = new Map();

      /** @param {string} socketId */
      function socketActif(socketId) {
        return !!socketId && io.sockets.sockets.has(socketId);
      }

      /** @param {string} socketId */
      function trouverEmployeParSocket(socketId) {
        for (const [empId, agent] of Object.entries(agentsConnectes)) {
          if (agent.socketId === socketId) return empId;
        }
        return null;
      }

      io.on('connection', (socket) => {
        console.log(`Client connecte : ${socket.id}`);

        socket.on('nouvelle_demande_conge',  (d) => { socket.broadcast.emit('nouvelle_demande_conge', d); });
        socket.on('nouvelle_message',        (d) => { socket.broadcast.emit('nouvelle_message', d); });
        socket.on('nouvelle_demande_pause',  (d) => { socket.broadcast.emit('nouvelle_demande_pause', d); });

        // ── Agent Python prêt ─────────────────────────────
        socket.on('agent_pret', (data) => {
          console.log('Agent pret socket=' + socket.id);
          agentsPython.set(socket.id, { connectedAt: new Date(), employeId: null });
          io.emit('agent_pret', data);
        });

        // ── Agent connecté avec employeId ─────────────────
        socket.on('agent_connecte', (data) => {
          const { employeId, employeNom, actif } = data;
          if (!employeId) return;
          const key = String(employeId);

          if (agentsPython.has(socket.id)) {
            const entry = agentsPython.get(socket.id) ?? null;
            if (entry) entry.employeId = key;
          } else {
            agentsPython.set(socket.id, { connectedAt: new Date(), employeId: key });
          }

          agentsConnectes[key] = {
            nom      : employeNom,
            actif    : !!actif,
            en_pause : false,
            socketId : socket.id,
            heure    : new Date().toLocaleTimeString(),
            journeeId: null,
          };
          console.log('Agent connecte : ' + employeNom + ' ID:' + employeId);
          io.emit('agent_connecte', data);
          io.emit('agent_liste', agentsConnectes);
        });

        // ── Statut agent ──────────────────────────────────
        socket.on('agent_statut', (data) => {
          const { employeId, employeNom, actif, journeeId, en_pause } = data;
          if (employeId == null) return;
          const key = String(employeId);

          if (!agentsPython.has(socket.id)) {
            agentsPython.set(socket.id, { connectedAt: new Date(), employeId: key });
          } else {
            const entry = agentsPython.get(socket.id) ?? null;
            if (entry) entry.employeId = key;
          }

          agentsConnectes[key] = {
            nom      : employeNom ?? agentsConnectes[key]?.nom ?? 'Inconnu',
            actif    : !!actif,
            en_pause : !!en_pause,
            socketId : socket.id,
            heure    : new Date().toLocaleTimeString(),
            journeeId: journeeId ?? agentsConnectes[key]?.journeeId ?? null,
          };

          console.log('Statut ' + employeNom + ' actif:' + actif + ' pause:' + en_pause);
          io.emit('agent_statut', data);
          io.emit('agent_liste', agentsConnectes);
        });

        // ── Agent fermé proprement ─────────────────────────
        socket.on('agent_ferme', (data) => {
          const key = String(data?.employeId);
          if (agentsConnectes[key]) {
            agentsConnectes[key].actif     = false;
            agentsConnectes[key].en_pause  = false;
            agentsConnectes[key].journeeId = null;
          }
          agentsPython.delete(socket.id);
          console.log('Agent ferme : emp ' + data?.employeId);
          io.emit('agent_ferme', data);
          io.emit('agent_liste', agentsConnectes);
        });

        // ── PING AGENT ────────────────────────────────────

        socket.on('ping_agent', (data) => {
          const { employeId } = data;
          const key   = employeId != null ? String(employeId) : null;
          const agent = key ? agentsConnectes[key] : undefined;

          let connecte = false;
          let installe = false;

          for (const [sid] of agentsPython.entries()) {
            if (socketActif(sid)) {
              connecte = true;
              installe = true;
              break;
            }
          }

          // Fallback : si agentsConnectes a l'employé et son socket est actif
          if (!connecte && agent && socketActif(agent.socketId)) {
            connecte = true;
            installe = true;
          }

          socket.emit('pong_agent', {
            employeId,
            installe,
            connecte,
            actifEmploye: agent?.actif    === true,
            en_pause    : agent?.en_pause === true,
            journeeId   : agent?.journeeId ?? null,
            heure       : new Date().toLocaleTimeString(),
          });
        });

        // ── Surveillance ──────────────────────────────────
        socket.on('capture_prise',   (d) => { console.log('Capture ' + d.employeNom + ' ' + d.tauxSimilarite + '%'); io.emit('capture_prise', d); });
        socket.on('capture_refusee', (d) => { io.emit('capture_refusee', d); });
        socket.on('activite_souris', (d) => { io.emit('activite_souris', d); });
        socket.on('nouvelle_alerte', (d) => { console.log('Alerte [' + d.type + '] ' + d.message); io.emit('nouvelle_alerte', d); });

        // ── Commandes admin → agent ───────────────────────
        socket.on('demande_capture',   (d) => { io.emit('demande_capture', d); });
        socket.on('demarrer_agent',    (d) => { console.log('Demarrer emp ' + d.employeId); io.emit('demarrer_agent', d); });
        socket.on('arreter_agent',     (d) => { console.log('Arreter emp ' + d.employeId);  io.emit('arreter_agent', d); });
        socket.on('show_console',      (d) => { io.emit('show_console', d); });
        socket.on('fermer_agent',      (d) => { console.log('Fermer emp ' + d?.employeId);  io.emit('fermer_agent', d); });
        socket.on('fermeture_bloquee', (d) => { io.emit('fermeture_bloquee', d); });

        // ── Pauses ────────────────────────────────────────
        socket.on('pause_debut',        (d) => { io.emit('pause_debut', d); });
        socket.on('pause_fin',          (d) => { io.emit('pause_fin', d); });
        socket.on('pause_approuvee',    (d) => { io.emit('pause_approuvee', d); });
        socket.on('pause_refusee',      (d) => { io.emit('pause_refusee', d); });
        socket.on('pause_rapide_debut', (d) => { io.emit('pause_rapide_debut', d); });

        // ── Nettoyage pauses ──────────────────────────────
        socket.on('pointage_sortie_nettoyage_pauses', async (data) => {
          const { employeId, journeeId } = data || {};
          try {
            if (!employeId || !journeeId) {
              io.emit('nettoyer_pauses_employe', { employeId, journeeId });
              return;
            }
            const pausesASupprimer = await strapi.documents('api::pause.pause').findMany({
              filters: { statut: { $eq: 'En attente' }, journee: { id: { $eq: journeeId } } }
            });
            for (const p of pausesASupprimer) {
              await strapi.documents('api::pause.pause').delete({ documentId: p.documentId });
            }
            io.emit('nettoyer_pauses_employe', { employeId, journeeId, deleted: pausesASupprimer.length });
            console.log('Nettoyage ' + pausesASupprimer.length + ' pause(s)');
          } catch (e) {
            console.error('Erreur nettoyage pauses:', e);
          }
        });

        // ── Déconnexion ───────────────────────────────────
        socket.on('disconnect', () => {
          if (agentsPython.has(socket.id)) {
            const info = agentsPython.get(socket.id) ?? null;
            agentsPython.delete(socket.id);

            if (info?.employeId && agentsConnectes[info.employeId]) {
              agentsConnectes[info.employeId].actif     = false;
              agentsConnectes[info.employeId].en_pause  = false;
              agentsConnectes[info.employeId].journeeId = null;
              console.log('Agent Python deconnecte : emp ' + info.employeId);
              io.emit('agent_liste', agentsConnectes);
            }
          } else {
            const empId = trouverEmployeParSocket(socket.id);
            if (empId && agentsConnectes[empId]) {
              agentsConnectes[empId].actif     = false;
              agentsConnectes[empId].en_pause  = false;
              agentsConnectes[empId].journeeId = null;
              console.log('Agent deconnecte : emp ' + empId);
              io.emit('agent_liste', agentsConnectes);
            }
          }
          console.log('Socket deconnecte : ' + socket.id);
        });
      });

      strapi.io = io;
    });
  },
};