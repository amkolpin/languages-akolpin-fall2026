-- Runs once when the local Postgres container is first created.
-- Tests run against this separate database so they never touch your real data.
CREATE DATABASE flowerpots_test;
