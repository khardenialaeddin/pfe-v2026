'use strict';

/**
 * capture service
 */

const { createCoreService } = require('@strapi/strapi').factories;

module.exports = createCoreService('api::capture.capture');
