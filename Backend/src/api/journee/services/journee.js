'use strict';

/**
 * journee service
 */

const { createCoreService } = require('@strapi/strapi').factories;

module.exports = createCoreService('api::journee.journee');
