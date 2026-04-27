'use strict';

const { createCoreController } = require('@strapi/strapi').factories;
const welcomeEmail = require('../../../emailTemplates/welcomeEmail');

module.exports = createCoreController('api::employe.employe', ({ strapi }) => ({

  // 🔥 Update GPS position
  async updatePosition(ctx) {
    const { id } = ctx.params;
    const { latitude, longitude } = ctx.request.body;

    if (latitude == null || longitude == null) {
      return ctx.badRequest('latitude et longitude sont requis');
    }

    const updated = await strapi.entityService.update(
      'api::employe.employe',
      id,
      {
        data: { latitude, longitude }
      }
    );

    return ctx.send({
      ok: true,
      data: updated
    });
  },

  // 📍 Get all employees with GPS
  async getLocalisations(ctx) {

    const employes = await strapi.entityService.findMany(
      'api::employe.employe',
      {
        fields: [
          'id',
          'nomComplet',
          'poste',
          'statut',
          'localisation',
          'latitude',
          'longitude',
          'email'
        ],
      }
    );

    const avecPosition = employes.filter(
      (e) => e.latitude != null && e.longitude != null
    );

    return ctx.send(avecPosition);
  },

  // 📧 Send welcome email
  async sendWelcomeEmail(ctx) {
    const { id } = ctx.params;

    const employe = await strapi.entityService.findOne(
      'api::employe.employe',
      id
    );

    if (!employe?.email) {
      return ctx.badRequest('Email introuvable pour cet employé');
    }

    await strapi.plugins['email'].services.email.send({
      to: employe.email,
      subject: 'Bienvenue 🎉',
      html: welcomeEmail(employe),
    });

    return ctx.send({
      ok: true,
      message: 'Email envoyé avec succès 🚀'
    });
  }

}));
