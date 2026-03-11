'use strict';

/**
 * pause service
 */

const { createCoreService } = require('@strapi/strapi').factories;

module.exports = createCoreService('api::pause.pause');
