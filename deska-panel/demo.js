// Exportación de Punteros en C del modo demo. Los fragmentos de las fuentes son paráfrasis de ejemplo.
export default {
  "format": "aprendiendo-machin",
  "version": 1,
  "demo": true,
  "title": "Punteros en C: de la dirección de memoria a las funciones",
  "callNumber": "PC",
  "lessons": [
    {
      "position": 1,
      "title": "¿Qué es un puntero?",
      "objective": "Explicar qué guarda un puntero y usar correctamente los operadores & y *.",
      "lessonMarkdown": "Cada variable de un programa en C vive en algún lugar de la memoria, y ese lugar tiene una **dirección**. Un **puntero** es una variable cuyo valor es, precisamente, una dirección de memoria [S1].\n\n## Declarar un puntero\n\nEl tipo de un puntero indica a qué tipo de dato apunta. `int *p;` declara `p` como «puntero a `int`»: `p` no guarda un entero, sino la dirección donde hay un entero [S1].\n\n## Los dos operadores clave\n\n| Operador | Nombre | Qué hace |\n| --- | --- | --- |\n| `&x` | dirección de | Devuelve la dirección de memoria de `x` |\n| `*p` | indirección | Accede al valor guardado en la dirección que contiene `p` |\n\nEl operador `&` obtiene la dirección de una variable y el operador `*`, aplicado a un puntero, accede al objeto al que apunta [S2]. Por eso, si `p = &x`, escribir `*p = 5` cambia el valor de `x`.\n\n> Un puntero sin inicializar contiene basura: desreferenciarlo es comportamiento indefinido. Inicialízalo con una dirección válida o con `NULL` [S3].\n",
      "exampleMarkdown": "```c\n#include <stdio.h>\n\nint main(void) {\n    int edad = 20;\n    int *p = &edad;      // p guarda la dirección de edad\n\n    printf(\"edad = %d\\n\", edad);   // 20\n    printf(\"*p   = %d\\n\", *p);     // 20: el valor en esa dirección\n\n    *p = 21;              // modificar a través del puntero\n    printf(\"edad = %d\\n\", edad);   // 21\n    return 0;\n}\n```\n\n`p` y `&edad` contienen la misma dirección; `*p` y `edad` son dos formas de nombrar el mismo entero.",
      "exercise": {
        "prompt": "Declara una variable `double precio = 9.5;` y un puntero que apunte a ella. Usando **solo el puntero**, aumenta el precio en un 10 % e imprime el resultado.",
        "hints": [
          "El puntero debe ser de tipo `double *`.",
          "Para leer y escribir el valor apuntado usa `*ptr`."
        ],
        "solution": "```c\ndouble precio = 9.5;\ndouble *ptr = &precio;\n*ptr = *ptr * 1.10;\nprintf(\"%.2f\\n\", *ptr);   // 10.45\n```"
      },
      "sources": [
        {
          "ref": "S1",
          "title": "Pointer declaration — cppreference.com",
          "url": "https://en.cppreference.com/w/c/language/pointer"
        },
        {
          "ref": "S2",
          "title": "Member access operators (address-of and dereference) — cppreference.com",
          "url": "https://en.cppreference.com/w/c/language/operator_member_access"
        },
        {
          "ref": "S3",
          "title": "Beej's Guide to C Programming — Pointers: Cower In Fear!",
          "url": "https://beej.us/guide/bgc/html/split/pointers.html"
        }
      ],
      "citations": [
        {
          "ref": "S1",
          "claim": "Un puntero es una variable cuyo valor es una dirección de memoria.",
          "excerpt": "Un puntero es un tipo de objeto que referencia a una función o a un objeto de otro tipo."
        },
        {
          "ref": "S2",
          "claim": "& obtiene la dirección de una variable y * accede al objeto apuntado.",
          "excerpt": "El operador * de indirección devuelve el objeto o la función al que apunta su operando puntero."
        },
        {
          "ref": "S3",
          "claim": "Desreferenciar un puntero sin inicializar es un error; se usa NULL para indicar que no apunta a nada.",
          "excerpt": "Usar un puntero que no apunta a una dirección válida es un error grave; NULL indica explícitamente que el puntero no apunta a nada."
        }
      ]
    },
    {
      "position": 2,
      "title": "Aritmética de punteros y arreglos",
      "objective": "Recorrer un arreglo con aritmética de punteros y relacionar p[i] con *(p + i).",
      "lessonMarkdown": "Cuando usas el nombre de un arreglo en una expresión, en la mayoría de los casos se convierte en un puntero a su primer elemento [S1].\n\n## Sumar a un puntero\n\nSi `p` apunta a un elemento de un arreglo, `p + 1` apunta al **siguiente elemento**, no al siguiente byte: el desplazamiento se mide en unidades del tipo apuntado [S2].\n\n## La equivalencia fundamental\n\n`a[i]` es, por definición, lo mismo que `*(a + i)` [S1]. Por eso puedes recorrer un arreglo con índices o moviendo un puntero, y el resultado es idéntico.\n\n- `p++` avanza al siguiente elemento.\n- Restar dos punteros del mismo arreglo da la distancia **en elementos** entre ellos [S2].\n- Salir de los límites del arreglo (salvo a la posición justo después del último) es comportamiento indefinido [S2].\n",
      "exampleMarkdown": "```c\nint notas[4] = {8, 6, 9, 7};\nint *p = notas;             // equivale a &notas[0]\n\nfor (int i = 0; i < 4; i++) {\n    printf(\"%d \", *(p + i)); // igual que notas[i]\n}\n\nint suma = 0;\nfor (int *q = notas; q < notas + 4; q++) {\n    suma += *q;              // recorrido moviendo el puntero\n}\n```",
      "exercise": {
        "prompt": "Escribe una función `int maximo(const int *v, int n)` que devuelva el mayor elemento del arreglo **sin usar corchetes** (`[]`).",
        "hints": [
          "Empieza suponiendo que el máximo es `*v`.",
          "Avanza con `v + i` o incrementando un puntero auxiliar."
        ],
        "solution": "```c\nint maximo(const int *v, int n) {\n    int max = *v;\n    for (const int *p = v + 1; p < v + n; p++) {\n        if (*p > max) max = *p;\n    }\n    return max;\n}\n```"
      },
      "sources": [
        {
          "ref": "S1",
          "title": "Array declaration — cppreference.com",
          "url": "https://en.cppreference.com/w/c/language/array"
        },
        {
          "ref": "S2",
          "title": "Arithmetic operators (pointer arithmetic) — cppreference.com",
          "url": "https://en.cppreference.com/w/c/language/operator_arithmetic"
        },
        {
          "ref": "S3",
          "title": "Beej's Guide to C Programming — Pointers II: Arithmetic",
          "url": "https://beej.us/guide/bgc/html/split/pointers2.html"
        }
      ],
      "citations": [
        {
          "ref": "S1",
          "claim": "El nombre de un arreglo se convierte en un puntero a su primer elemento.",
          "excerpt": "Cuando un arreglo se usa en una expresión, se convierte implícitamente en un puntero a su primer elemento."
        },
        {
          "ref": "S2",
          "claim": "p + 1 apunta al siguiente elemento: el desplazamiento se mide en elementos.",
          "excerpt": "Si el puntero apunta a un elemento de un arreglo, sumarle un entero n lo desplaza n elementos."
        },
        {
          "ref": "S1",
          "claim": "a[i] es equivalente a *(a + i).",
          "excerpt": "La expresión E1[E2] es idéntica a *((E1)+(E2))."
        }
      ]
    },
    {
      "position": 3,
      "title": "Punteros como parámetros de funciones",
      "objective": "Usar punteros como parámetros para que una función modifique variables del llamador.",
      "lessonMarkdown": "En C los argumentos se pasan **por valor**: la función recibe una copia y modificarla no afecta a la variable original [S1].\n\n## Simular el paso por referencia\n\nSi la función recibe la **dirección** de la variable, puede modificar el original a través de ella [S2]. Quien llama pasa `&x` y la función trabaja con `*parametro`.\n\n## Cuándo usarlo\n\n- Para devolver más de un resultado (por ejemplo, cociente y resto).\n- Para evitar copiar estructuras grandes; si no deben cambiar, declara el parámetro como `const` [S2].\n\n> Nunca devuelvas la dirección de una variable local: deja de existir al terminar la función y el puntero queda **colgante** [S3].\n",
      "exampleMarkdown": "```c\nvoid intercambiar(int *a, int *b) {\n    int tmp = *a;\n    *a = *b;\n    *b = tmp;\n}\n\nint main(void) {\n    int x = 1, y = 2;\n    intercambiar(&x, &y);   // se pasan las direcciones\n    printf(\"%d %d\\n\", x, y); // 2 1\n}\n```",
      "exercise": {
        "prompt": "Escribe `void dividir(int a, int b, int *cociente, int *resto)` que guarde el cociente y el resto de `a / b` en las variables del llamador. Muestra cómo llamarla.",
        "hints": [
          "Asigna con `*cociente = ...`.",
          "Al llamar, pasa `&c` y `&r`."
        ],
        "solution": "```c\nvoid dividir(int a, int b, int *cociente, int *resto) {\n    *cociente = a / b;\n    *resto = a % b;\n}\n\nint c, r;\ndividir(17, 5, &c, &r);   // c = 3, r = 2\n```"
      },
      "sources": [
        {
          "ref": "S1",
          "title": "Function call operator — cppreference.com",
          "url": "https://en.cppreference.com/w/c/language/operator_other"
        },
        {
          "ref": "S2",
          "title": "Beej's Guide to C Programming — Passing Pointers as Arguments",
          "url": "https://beej.us/guide/bgc/html/split/pointers.html"
        },
        {
          "ref": "S3",
          "title": "Lifetime — cppreference.com",
          "url": "https://en.cppreference.com/w/c/language/lifetime"
        }
      ],
      "citations": [
        {
          "ref": "S1",
          "claim": "En C los argumentos se pasan por valor: la función recibe una copia.",
          "excerpt": "Cada parámetro se inicializa con una copia del valor del argumento correspondiente."
        },
        {
          "ref": "S2",
          "claim": "Pasando la dirección, la función puede modificar la variable original.",
          "excerpt": "Si pasas un puntero a una variable, la función puede usarlo para modificar la variable original."
        },
        {
          "ref": "S3",
          "claim": "Devolver la dirección de una variable local deja un puntero colgante.",
          "excerpt": "Usar un puntero a un objeto cuya vida terminó es comportamiento indefinido."
        }
      ]
    }
  ]
};
