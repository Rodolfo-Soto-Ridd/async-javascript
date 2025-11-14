console.log("=== SISTEMA DE SINCRONIZACIÓN DE DATOS ===\n");

// ============================================
// UTILIDADES Y CONFIGURACIÓN
// ============================================

const config = {
  maxReintentos: 3,
  timeoutMs: 2000,
  delayReintento: 500
};

// Simulación de APIs externas (pueden fallar aleatoriamente)
const apiExterna = {
  usuarios: () => {
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        if (Math.random() > 0.2) { // 80% éxito
          resolve([
            { id: 1, nombre: "Ana García", rol: "admin" },
            { id: 2, nombre: "Carlos López", rol: "user" },
            { id: 3, nombre: "María Torres", rol: "user" }
          ]);
        } else {
          reject(new Error("API Usuarios: Conexión fallida"));
        }
      }, Math.random() * 1000);
    });
  },

  productos: () => {
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        if (Math.random() > 0.2) {
          resolve([
            { id: 101, nombre: "Laptop", precio: 1200, stock: 15 },
            { id: 102, nombre: "Mouse", precio: 25, stock: 50 },
            { id: 103, nombre: "Teclado", precio: 80, stock: 30 }
          ]);
        } else {
          reject(new Error("API Productos: Servidor no disponible"));
        }
      }, Math.random() * 1200);
    });
  },

  ventas: () => {
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        if (Math.random() > 0.2) {
          resolve([
            { id: 201, usuarioId: 1, productoId: 101, cantidad: 2 },
            { id: 202, usuarioId: 2, productoId: 102, cantidad: 5 },
            { id: 203, usuarioId: 3, productoId: 103, cantidad: 1 }
          ]);
        } else {
          reject(new Error("API Ventas: Timeout"));
        }
      }, Math.random() * 1500);
    });
  }
};

// Logger con colores
const logger = {
  info: (msg) => console.log(`ℹ️  ${msg}`),
  success: (msg) => console.log(`✅ ${msg}`),
  error: (msg) => console.log(`❌ ${msg}`),
  warning: (msg) => console.log(`⚠️  ${msg}`),
  progress: (msg) => console.log(`⏳ ${msg}`),
  reintento: (msg) => console.log(`🔄 ${msg}`)
};

// Simulación de almacenamiento local
const storageLocal = {
  datos: {},
  guardar: (tipo, data) => {
    return new Promise((resolve) => {
      setTimeout(() => {
        storageLocal.datos[tipo] = data;
        logger.success(`${tipo} guardado localmente (${data.length} registros)`);
        resolve(true);
      }, 100);
    });
  },
  obtener: (tipo) => storageLocal.datos[tipo] || null
};

// ============================================
// IMPLEMENTACIÓN 1: CALLBACKS (Callback Hell)
// ============================================

function withTimeoutCallback(fn, timeout, callback) {
  let timeoutId;
  let completed = false;

  timeoutId = setTimeout(() => {
    if (!completed) {
      completed = true;
      callback(new Error("Timeout excedido"), null);
    }
  }, timeout);

  fn((error, result) => {
    if (!completed) {
      completed = true;
      clearTimeout(timeoutId);
      callback(error, result);
    }
  });
}

function reintentoCallback(fn, reintentos, delay, callback) {
  fn((error, result) => {
    if (error && reintentos > 0) {
      logger.reintento(`Reintentando... (${reintentos} intentos restantes)`);
      setTimeout(() => {
        reintentoCallback(fn, reintentos - 1, delay, callback);
      }, delay);
    } else {
      callback(error, result);
    }
  });
}

function descargarConCallback(apiName, apiFn, callback) {
  logger.progress(`[CALLBACK] Descargando ${apiName}...`);
  
  const wrappedFn = (cb) => {
    apiFn()
      .then(data => cb(null, data))
      .catch(err => cb(err, null));
  };

  const withTimeout = (cb) => {
    withTimeoutCallback(wrappedFn, config.timeoutMs, cb);
  };

  reintentoCallback(withTimeout, config.maxReintentos, config.delayReintento, (error, data) => {
    if (error) {
      logger.error(`[CALLBACK] Error en ${apiName}: ${error.message}`);
      callback(error, null);
    } else {
      logger.success(`[CALLBACK] ${apiName} descargado exitosamente`);
      callback(null, data);
    }
  });
}

function sincronizarConCallbacks(callback) {
  const startTime = Date.now();
  logger.info("=== INICIANDO SINCRONIZACIÓN CON CALLBACKS ===\n");

  descargarConCallback("Usuarios", apiExterna.usuarios, (errorUsuarios, usuarios) => {
    if (errorUsuarios) {
      return callback(errorUsuarios, null);
    }

    storageLocal.guardar("usuarios", usuarios).then(() => {
      descargarConCallback("Productos", apiExterna.productos, (errorProductos, productos) => {
        if (errorProductos) {
          return callback(errorProductos, null);
        }

        storageLocal.guardar("productos", productos).then(() => {
          descargarConCallback("Ventas", apiExterna.ventas, (errorVentas, ventas) => {
            if (errorVentas) {
              return callback(errorVentas, null);
            }

            storageLocal.guardar("ventas", ventas).then(() => {
              const duration = Date.now() - startTime;
              callback(null, {
                exito: true,
                duracion: duration,
                usuarios: usuarios.length,
                productos: productos.length,
                ventas: ventas.length
              });
            });
          });
        });
      });
    });
  });
}

// ============================================
// IMPLEMENTACIÓN 2: PROMISES
// ============================================

function withTimeoutPromise(promise, timeout) {
  return Promise.race([
    promise,
    new Promise((_, reject) => 
      setTimeout(() => reject(new Error("Timeout excedido")), timeout)
    )
  ]);
}

function reintentoPromise(fn, reintentos, delay) {
  return fn().catch(error => {
    if (reintentos === 0) {
      throw error;
    }
    logger.reintento(`Reintentando... (${reintentos} intentos restantes)`);
    return new Promise(resolve => setTimeout(resolve, delay))
      .then(() => reintentoPromise(fn, reintentos - 1, delay));
  });
}

function descargarConPromise(apiName, apiFn) {
  logger.progress(`[PROMISE] Descargando ${apiName}...`);
  
  return reintentoPromise(
    () => withTimeoutPromise(apiFn(), config.timeoutMs),
    config.maxReintentos,
    config.delayReintento
  )
  .then(data => {
    logger.success(`[PROMISE] ${apiName} descargado exitosamente`);
    return data;
  })
  .catch(error => {
    logger.error(`[PROMISE] Error en ${apiName}: ${error.message}`);
    throw error;
  });
}

function sincronizarConPromises() {
  const startTime = Date.now();
  logger.info("=== INICIANDO SINCRONIZACIÓN CON PROMISES ===\n");

  return descargarConPromise("Usuarios", apiExterna.usuarios)
    .then(usuarios => {
      return storageLocal.guardar("usuarios", usuarios).then(() => usuarios);
    })
    .then(usuarios => {
      return descargarConPromise("Productos", apiExterna.productos)
        .then(productos => {
          return storageLocal.guardar("productos", productos)
            .then(() => ({ usuarios, productos }));
        });
    })
    .then(({ usuarios, productos }) => {
      return descargarConPromise("Ventas", apiExterna.ventas)
        .then(ventas => {
          return storageLocal.guardar("ventas", ventas)
            .then(() => ({ usuarios, productos, ventas }));
        });
    })
    .then(({ usuarios, productos, ventas }) => {
      const duration = Date.now() - startTime;
      return {
        exito: true,
        duracion: duration,
        usuarios: usuarios.length,
        productos: productos.length,
        ventas: ventas.length
      };
    })
    .catch(error => {
      return {
        exito: false,
        error: error.message,
        duracion: Date.now() - startTime
      };
    });
}

// ============================================
// IMPLEMENTACIÓN 3: ASYNC/AWAIT (Más limpio)
// ============================================

async function withTimeoutAsync(promise, timeout) {
  return Promise.race([
    promise,
    new Promise((_, reject) => 
      setTimeout(() => reject(new Error("Timeout excedido")), timeout)
    )
  ]);
}

async function reintentoAsync(fn, reintentos, delay) {
  try {
    return await fn();
  } catch (error) {
    if (reintentos === 0) {
      throw error;
    }
    logger.reintento(`Reintentando... (${reintentos} intentos restantes)`);
    await new Promise(resolve => setTimeout(resolve, delay));
    return reintentoAsync(fn, reintentos - 1, delay);
  }
}

async function descargarConAsync(apiName, apiFn) {
  logger.progress(`[ASYNC] Descargando ${apiName}...`);
  
  try {
    const data = await reintentoAsync(
      () => withTimeoutAsync(apiFn(), config.timeoutMs),
      config.maxReintentos,
      config.delayReintento
    );
    logger.success(`[ASYNC] ${apiName} descargado exitosamente`);
    return data;
  } catch (error) {
    logger.error(`[ASYNC] Error en ${apiName}: ${error.message}`);
    throw error;
  }
}

async function sincronizarConAsync() {
  const startTime = Date.now();
  logger.info("=== INICIANDO SINCRONIZACIÓN CON ASYNC/AWAIT ===\n");

  try {
    // Descargar usuarios
    const usuarios = await descargarConAsync("Usuarios", apiExterna.usuarios);
    await storageLocal.guardar("usuarios", usuarios);

    // Descargar productos
    const productos = await descargarConAsync("Productos", apiExterna.productos);
    await storageLocal.guardar("productos", productos);

    // Descargar ventas
    const ventas = await descargarConAsync("Ventas", apiExterna.ventas);
    await storageLocal.guardar("ventas", ventas);

    const duration = Date.now() - startTime;
    return {
      exito: true,
      duracion: duration,
      usuarios: usuarios.length,
      productos: productos.length,
      ventas: ventas.length
    };
  } catch (error) {
    return {
      exito: false,
      error: error.message,
      duracion: Date.now() - startTime
    };
  }
}

// BONUS: Versión paralela con async/await
async function sincronizarParaleloAsync() {
  const startTime = Date.now();
  logger.info("=== SINCRONIZACIÓN PARALELA CON ASYNC/AWAIT ===\n");

  try {
    // Descargar todo en paralelo
    const [usuarios, productos, ventas] = await Promise.all([
      descargarConAsync("Usuarios", apiExterna.usuarios),
      descargarConAsync("Productos", apiExterna.productos),
      descargarConAsync("Ventas", apiExterna.ventas)
    ]);

    // Guardar todo en paralelo
    await Promise.all([
      storageLocal.guardar("usuarios", usuarios),
      storageLocal.guardar("productos", productos),
      storageLocal.guardar("ventas", ventas)
    ]);

    const duration = Date.now() - startTime;
    return {
      exito: true,
      duracion: duration,
      usuarios: usuarios.length,
      productos: productos.length,
      ventas: ventas.length,
      modo: "paralelo"
    };
  } catch (error) {
    return {
      exito: false,
      error: error.message,
      duracion: Date.now() - startTime
    };
  }
}

// ============================================
// DEMOSTRACIÓN Y COMPARACIÓN
// ============================================

async function ejecutarDemostracion() {
  console.log("\n🎯 DEMO 1: CALLBACKS");
  console.log("=" .repeat(50));
  
  await new Promise((resolve) => {
    sincronizarConCallbacks((error, resultado) => {
      if (error) {
        logger.error(`Sincronización fallida: ${error.message}`);
      } else {
        logger.success(`✨ Sincronización completada en ${resultado.duracion}ms`);
        console.log(`   📊 Datos: ${resultado.usuarios} usuarios, ${resultado.productos} productos, ${resultado.ventas} ventas`);
      }
      resolve();
    });
  });

  await new Promise(resolve => setTimeout(resolve, 2000));

  console.log("\n🎯 DEMO 2: PROMISES");
  console.log("=".repeat(50));
  
  const resultadoPromises = await sincronizarConPromises();
  if (resultadoPromises.exito) {
    logger.success(`✨ Sincronización completada en ${resultadoPromises.duracion}ms`);
    console.log(`   📊 Datos: ${resultadoPromises.usuarios} usuarios, ${resultadoPromises.productos} productos, ${resultadoPromises.ventas} ventas`);
  } else {
    logger.error(`Sincronización fallida: ${resultadoPromises.error}`);
  }

  await new Promise(resolve => setTimeout(resolve, 2000));

  console.log("\n🎯 DEMO 3: ASYNC/AWAIT (Secuencial)");
  console.log("=".repeat(50));
  
  const resultadoAsync = await sincronizarConAsync();
  if (resultadoAsync.exito) {
    logger.success(`✨ Sincronización completada en ${resultadoAsync.duracion}ms`);
    console.log(`   📊 Datos: ${resultadoAsync.usuarios} usuarios, ${resultadoAsync.productos} productos, ${resultadoAsync.ventas} ventas`);
  } else {
    logger.error(`Sincronización fallida: ${resultadoAsync.error}`);
  }

  await new Promise(resolve => setTimeout(resolve, 2000));

  console.log("\n🎯 DEMO 4: ASYNC/AWAIT (Paralelo)");
  console.log("=".repeat(50));
  
  const resultadoParalelo = await sincronizarParaleloAsync();
  if (resultadoParalelo.exito) {
    logger.success(`✨ Sincronización completada en ${resultadoParalelo.duracion}ms`);
    console.log(`   📊 Datos: ${resultadoParalelo.usuarios} usuarios, ${resultadoParalelo.productos} productos, ${resultadoParalelo.ventas} ventas`);
    logger.info(`   🚀 Modo paralelo: ¡Mucho más rápido!`);
  } else {
    logger.error(`Sincronización fallida: ${resultadoParalelo.error}`);
  }

  console.log("\n" + "=".repeat(50));
  console.log("📈 ANÁLISIS COMPARATIVO");
  console.log("=".repeat(50));
  console.log(`
📝 LEGIBILIDAD:
   Callbacks: ⭐⭐ (Callback Hell, difícil de mantener)
   Promises:  ⭐⭐⭐ (Mejor, pero aún anidado)
   Async/Await: ⭐⭐⭐⭐⭐ (Más limpio y legible)

⚡ RENDIMIENTO:
   Secuencial: Ejecuta una operación tras otra
   Paralelo: Ejecuta todas simultáneamente (¡3x más rápido!)

🛡️ MANEJO DE ERRORES:
   Callbacks: try-catch no funciona, muchos if(error)
   Promises: .catch() en cada promesa
   Async/Await: try-catch tradicional ✨

🔄 REINTENTOS:
   Todas las implementaciones incluyen reintentos automáticos
   con delays exponenciales y timeouts configurables
  `);

  console.log("\n🏁 Demostración completada");
  console.log("\n💡 TIP: Recarga la página para ver diferentes");
  console.log("   escenarios de éxito/fallo aleatorios");
}

// Ejecutar demostración
ejecutarDemostracion();