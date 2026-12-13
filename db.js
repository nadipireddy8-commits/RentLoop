// Database connection (MySQL via Sequelize) with a connection pool for many users at once
const { Sequelize } = require("sequelize");

// Tests can use sqlite in memory; production always uses MySQL
if (process.env.DB_DIALECT === "sqlite") {
  module.exports = new Sequelize({ dialect: "sqlite", storage: ":memory:", logging: false });
  return;
}

const host = process.env.DB_HOST || "localhost";
const dialectOptions = {};
if (["localhost", "127.0.0.1"].includes(host)) dialectOptions.allowPublicKeyRetrieval = true; // local MySQL 8
if (process.env.DB_SSL === "true") dialectOptions.ssl = { rejectUnauthorized: true };       // hosted MySQL

module.exports = new Sequelize(
  process.env.DB_NAME || "rentloop", process.env.DB_USER || "root", process.env.DB_PASSWORD || "",
  {
    host, port: process.env.DB_PORT || 3306, dialect: "mysql", logging: false, dialectOptions,
    pool: { max: Number(process.env.DB_POOL_MAX) || 20, min: 2, idle: 10000, acquire: 30000 }
  }
);
