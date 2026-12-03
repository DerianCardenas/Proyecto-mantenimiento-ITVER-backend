-- Catálogo oficial de edificios del ITVER (según plano del campus).
-- Aditivo e idempotente: no borra edificios referenciados por tickets.
ALTER TABLE buildings ALTER COLUMN location TYPE TEXT;

INSERT INTO buildings (name, location) VALUES
  ('A - UDIM', 'UDIM'),
  ('B - Centro de Idiomas', 'Centro de Idiomas, Depto. de Recursos Materiales'),
  ('C - Mantenimiento y Equipo', 'Depto. de Mantenimiento y Equipo, Hangar y Taller de Fundición'),
  ('D - Laboratorios Pesados', 'Laboratorios Pesados de Ing. Química, Ing. Mecánica e Ing. Eléctrica y Anexo de Ingta. Eléctrica'),
  ('E - Comunicación y Cs. Económico Administrativas', 'Depto. de Comunicación y Difusión, Depto. de Ciencias Económico Administrativas y salones de clases'),
  ('F - Ing. Química y Bioquímica', 'Depto. de Ing. Química y Bioquímica y Laboratorios de Posgrado e Investigación'),
  ('G - Actividades Extraescolares', 'Depto. de Actividades Extraescolares'),
  ('H - Cafetería', 'Cafetería'),
  ('J - Salones y Sala Raúl Limón', 'Salones de Clases y Sala "Raúl Limón"'),
  ('K - Ciencias Básicas', 'Depto. de Ciencias Básicas, Salones de Clases y sala "Antonio Escome Nahím"'),
  ('L - Lab. Química Orgánica e Inorgánica', 'Laboratorio de Química Orgánica e Inorgánica'),
  ('M - Subdirección Académica', 'Subdirección Académica, Desarrollo Académico, Depto. de Estudios de Posgrado e Investigación, Depto. de Estudios Profesionales'),
  ('N - Dirección y Administración', 'Dirección, Subdirección de Planeación y Vinculación, Subdirección Administrativa, Depto. de Planeación, Programación y Presupuestación, Depto. de Recursos Financieros, Depto. de Recursos Humanos, Depto. de Recursos Escolares'),
  ('O - Centro de Información y Biblioteca', 'Depto. del Centro de Información, Biblioteca, Salas Audiovisuales'),
  ('P - Coordinación Deportiva', 'Coordinación Deportiva'),
  ('Q - Salones de Dibujo', 'Salones de dibujo'),
  ('R - Ing. Industrial', 'Depto. de Ing. Industrial'),
  ('S - Ing. Mecatrónica y Electrónica', 'Depto. de Ing. Mecatrónica y Electrónica'),
  ('T - Ing. Eléctrica y Electrónica', 'Depto. de Ing. Eléctrica y Electrónica'),
  ('U - Sistemas y Computación', 'Depto. de Ing. de Sistemas y Computación, Depto. de Centro de Cómputo'),
  ('V - Unidad', 'Unidad'),
  ('W - Lab. Ing. Industrial', 'Laboratorio de Ing. Industrial'),
  ('X - Unidad Académica 300 III', 'Unidad Académica 300 III'),
  ('Y - Lic. Administración', 'Depto. Lic Administración')
ON CONFLICT (name) DO UPDATE SET location = EXCLUDED.location;

-- Retirar edificios genéricos de la semilla original si ningún ticket los usa.
DELETE FROM buildings b
 WHERE b.name IN ('Edificio Principal','Edificio de Mantenimiento','Laboratorio de Computo',
                  'Biblioteca','Edificio de Ingenieria','Cancha Deportiva','Cafeteria','Administracion')
   AND NOT EXISTS (SELECT 1 FROM tickets t WHERE t.building_id = b.id);
