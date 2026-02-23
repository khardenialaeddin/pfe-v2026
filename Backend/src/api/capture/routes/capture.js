'use strict';

/**
 * capture router
 */

const { createCoreRouter } = require('@strapi/strapi').factories;

module.exports = createCoreRouter('api::capture.capture');
