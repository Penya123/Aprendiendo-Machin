import type { FixtureCourse } from "./types";

/**
 * Curso de ejemplo para el tema de referencia de la demo.
 * Los fragmentos de las fuentes son paráfrasis de ejemplo para el modo demo;
 * la entrega se graba con búsqueda real (Parallel Search) desde el backend.
 */
export const punterosEnC: FixtureCourse = {
  title: "Punteros en C: de la dirección de memoria a las funciones",
  summary:
    "Un minicurso de tres lecciones para entender qué guarda un puntero, cómo recorrer arreglos con aritmética de punteros y cómo usarlos para que una función modifique variables de quien la llama.",
  units: [
    {
      title: "¿Qué es un puntero?",
      objective: "Explicar qué guarda un puntero y usar correctamente los operadores & y *.",
      lessonMarkdown: `Cada variable de un programa en C vive en algún lugar de la memoria, y ese lugar tiene una **dirección**. Un **puntero** es una variable cuyo valor es, precisamente, una dirección de memoria [S1].

## Declarar un puntero

El tipo de un puntero indica a qué tipo de dato apunta. \`int *p;\` declara \`p\` como «puntero a \`int\`»: \`p\` no guarda un entero, sino la dirección donde hay un entero [S1].

## Los dos operadores clave

| Operador | Nombre | Qué hace |
| --- | --- | --- |
| \`&x\` | dirección de | Devuelve la dirección de memoria de \`x\` |
| \`*p\` | indirección | Accede al valor guardado en la dirección que contiene \`p\` |

El operador \`&\` obtiene la dirección de una variable y el operador \`*\`, aplicado a un puntero, accede al objeto al que apunta [S2]. Por eso, si \`p = &x\`, escribir \`*p = 5\` cambia el valor de \`x\`.

> Un puntero sin inicializar contiene basura: desreferenciarlo es comportamiento indefinido. Inicialízalo con una dirección válida o con \`NULL\` [S3].
`,
      exampleMarkdown: `\`\`\`c
#include <stdio.h>

int main(void) {
    int edad = 20;
    int *p = &edad;      // p guarda la dirección de edad

    printf("edad = %d\\n", edad);   // 20
    printf("*p   = %d\\n", *p);     // 20: el valor en esa dirección

    *p = 21;              // modificar a través del puntero
    printf("edad = %d\\n", edad);   // 21
    return 0;
}
\`\`\`

\`p\` y \`&edad\` contienen la misma dirección; \`*p\` y \`edad\` son dos formas de nombrar el mismo entero.`,
      exercise: {
        prompt:
          "Declara una variable `double precio = 9.5;` y un puntero que apunte a ella. Usando **solo el puntero**, aumenta el precio en un 10 % e imprime el resultado.",
        hints: ["El puntero debe ser de tipo `double *`.", "Para leer y escribir el valor apuntado usa `*ptr`."],
        solution: `\`\`\`c
double precio = 9.5;
double *ptr = &precio;
*ptr = *ptr * 1.10;
printf("%.2f\\n", *ptr);   // 10.45
\`\`\``,
      },
      sources: [
        {
          ref: "S1",
          title: "Pointer declaration — cppreference.com",
          url: "https://en.cppreference.com/w/c/language/pointer",
          excerpts: [
            "Un puntero es un tipo de objeto que referencia a una función o a un objeto de otro tipo.",
            "La declaración `int *p` declara p como puntero a int.",
          ],
        },
        {
          ref: "S2",
          title: "Member access operators (address-of and dereference) — cppreference.com",
          url: "https://en.cppreference.com/w/c/language/operator_member_access",
          excerpts: [
            "El operador & devuelve la dirección de su operando.",
            "El operador * de indirección devuelve el objeto o la función al que apunta su operando puntero.",
          ],
        },
        {
          ref: "S3",
          title: "Beej's Guide to C Programming — Pointers: Cower In Fear!",
          url: "https://beej.us/guide/bgc/html/split/pointers.html",
          excerpts: [
            "Usar un puntero que no apunta a una dirección válida es un error grave; NULL indica explícitamente que el puntero no apunta a nada.",
          ],
        },
      ],
      citations: [
        {
          sourceRef: "S1",
          claim: "Un puntero es una variable cuyo valor es una dirección de memoria.",
          excerpt: "Un puntero es un tipo de objeto que referencia a una función o a un objeto de otro tipo.",
        },
        {
          sourceRef: "S2",
          claim: "& obtiene la dirección de una variable y * accede al objeto apuntado.",
          excerpt: "El operador * de indirección devuelve el objeto o la función al que apunta su operando puntero.",
        },
        {
          sourceRef: "S3",
          claim:
            "Desreferenciar un puntero sin inicializar es un error; se usa NULL para indicar que no apunta a nada.",
          excerpt:
            "Usar un puntero que no apunta a una dirección válida es un error grave; NULL indica explícitamente que el puntero no apunta a nada.",
        },
      ],
      questions: [
        {
          prompt: "Si `int x = 7; int *p = &x;`, ¿qué valor tiene la expresión `*p`?",
          objective: "Usar correctamente el operador de indirección *.",
          options: ["La dirección de memoria de x", "7", "La dirección de memoria de p", "No compila"],
          correct: 1,
          explanation: "`p` guarda la dirección de `x`; `*p` accede al valor almacenado en esa dirección, que es 7.",
        },
        {
          prompt: "¿Qué guarda la variable `p` después de `int *p = &x;`?",
          objective: "Explicar qué guarda un puntero.",
          options: [
            "Una copia del valor de x",
            "La dirección de memoria de x",
            "El tamaño en bytes de x",
            "Un entero aleatorio",
          ],
          correct: 1,
          explanation: "Un puntero guarda una dirección. `&x` produce la dirección de `x`, que se asigna a `p`.",
        },
      ],
    },
    {
      title: "Aritmética de punteros y arreglos",
      objective: "Recorrer un arreglo con aritmética de punteros y relacionar p[i] con *(p + i).",
      lessonMarkdown: `Cuando usas el nombre de un arreglo en una expresión, en la mayoría de los casos se convierte en un puntero a su primer elemento [S1].

## Sumar a un puntero

Si \`p\` apunta a un elemento de un arreglo, \`p + 1\` apunta al **siguiente elemento**, no al siguiente byte: el desplazamiento se mide en unidades del tipo apuntado [S2].

## La equivalencia fundamental

\`a[i]\` es, por definición, lo mismo que \`*(a + i)\` [S1]. Por eso puedes recorrer un arreglo con índices o moviendo un puntero, y el resultado es idéntico.

- \`p++\` avanza al siguiente elemento.
- Restar dos punteros del mismo arreglo da la distancia **en elementos** entre ellos [S2].
- Salir de los límites del arreglo (salvo a la posición justo después del último) es comportamiento indefinido [S2].
`,
      exampleMarkdown: `\`\`\`c
int notas[4] = {8, 6, 9, 7};
int *p = notas;             // equivale a &notas[0]

for (int i = 0; i < 4; i++) {
    printf("%d ", *(p + i)); // igual que notas[i]
}

int suma = 0;
for (int *q = notas; q < notas + 4; q++) {
    suma += *q;              // recorrido moviendo el puntero
}
\`\`\``,
      exercise: {
        prompt:
          "Escribe una función `int maximo(const int *v, int n)` que devuelva el mayor elemento del arreglo **sin usar corchetes** (`[]`).",
        hints: ["Empieza suponiendo que el máximo es `*v`.", "Avanza con `v + i` o incrementando un puntero auxiliar."],
        solution: `\`\`\`c
int maximo(const int *v, int n) {
    int max = *v;
    for (const int *p = v + 1; p < v + n; p++) {
        if (*p > max) max = *p;
    }
    return max;
}
\`\`\``,
      },
      sources: [
        {
          ref: "S1",
          title: "Array declaration — cppreference.com",
          url: "https://en.cppreference.com/w/c/language/array",
          excerpts: [
            "Cuando un arreglo se usa en una expresión, se convierte implícitamente en un puntero a su primer elemento.",
            "La expresión E1[E2] es idéntica a *((E1)+(E2)).",
          ],
        },
        {
          ref: "S2",
          title: "Arithmetic operators (pointer arithmetic) — cppreference.com",
          url: "https://en.cppreference.com/w/c/language/operator_arithmetic",
          excerpts: [
            "Si el puntero apunta a un elemento de un arreglo, sumarle un entero n lo desplaza n elementos.",
            "Restar dos punteros a elementos del mismo arreglo da la diferencia de sus índices.",
          ],
        },
        {
          ref: "S3",
          title: "Beej's Guide to C Programming — Pointers II: Arithmetic",
          url: "https://beej.us/guide/bgc/html/split/pointers2.html",
          excerpts: ["Puedes recorrer un arreglo incrementando un puntero en lugar de usar un índice."],
        },
      ],
      citations: [
        {
          sourceRef: "S1",
          claim: "El nombre de un arreglo se convierte en un puntero a su primer elemento.",
          excerpt:
            "Cuando un arreglo se usa en una expresión, se convierte implícitamente en un puntero a su primer elemento.",
        },
        {
          sourceRef: "S2",
          claim: "p + 1 apunta al siguiente elemento: el desplazamiento se mide en elementos.",
          excerpt: "Si el puntero apunta a un elemento de un arreglo, sumarle un entero n lo desplaza n elementos.",
        },
        {
          sourceRef: "S1",
          claim: "a[i] es equivalente a *(a + i).",
          excerpt: "La expresión E1[E2] es idéntica a *((E1)+(E2)).",
        },
      ],
      questions: [
        {
          prompt: "Con `int a[5]; int *p = a;`, ¿a qué apunta `p + 2`?",
          objective: "Aplicar la aritmética de punteros sobre arreglos.",
          options: ["Al byte 2 del arreglo", "A a[2]", "A a[1]", "A la dirección de p más 2 bytes"],
          correct: 1,
          explanation: "La aritmética de punteros avanza en elementos del tipo apuntado: `p + 2` apunta a `a[2]`.",
        },
        {
          prompt: "¿Qué expresión es equivalente a `v[3]`?",
          objective: "Relacionar p[i] con *(p + i).",
          options: ["*v + 3", "&v + 3", "*(v + 3)", "v + 3"],
          correct: 2,
          explanation: "`v[3]` se define como `*(v + 3)`. `*v + 3` suma 3 al primer elemento, que es otra cosa.",
        },
      ],
    },
    {
      title: "Punteros como parámetros de funciones",
      objective: "Usar punteros como parámetros para que una función modifique variables del llamador.",
      lessonMarkdown: `En C los argumentos se pasan **por valor**: la función recibe una copia y modificarla no afecta a la variable original [S1].

## Simular el paso por referencia

Si la función recibe la **dirección** de la variable, puede modificar el original a través de ella [S2]. Quien llama pasa \`&x\` y la función trabaja con \`*parametro\`.

## Cuándo usarlo

- Para devolver más de un resultado (por ejemplo, cociente y resto).
- Para evitar copiar estructuras grandes; si no deben cambiar, declara el parámetro como \`const\` [S2].

> Nunca devuelvas la dirección de una variable local: deja de existir al terminar la función y el puntero queda **colgante** [S3].
`,
      exampleMarkdown: `\`\`\`c
void intercambiar(int *a, int *b) {
    int tmp = *a;
    *a = *b;
    *b = tmp;
}

int main(void) {
    int x = 1, y = 2;
    intercambiar(&x, &y);   // se pasan las direcciones
    printf("%d %d\\n", x, y); // 2 1
}
\`\`\``,
      exercise: {
        prompt:
          "Escribe `void dividir(int a, int b, int *cociente, int *resto)` que guarde el cociente y el resto de `a / b` en las variables del llamador. Muestra cómo llamarla.",
        hints: ["Asigna con `*cociente = ...`.", "Al llamar, pasa `&c` y `&r`."],
        solution: `\`\`\`c
void dividir(int a, int b, int *cociente, int *resto) {
    *cociente = a / b;
    *resto = a % b;
}

int c, r;
dividir(17, 5, &c, &r);   // c = 3, r = 2
\`\`\``,
      },
      sources: [
        {
          ref: "S1",
          title: "Function call operator — cppreference.com",
          url: "https://en.cppreference.com/w/c/language/operator_other",
          excerpts: ["Cada parámetro se inicializa con una copia del valor del argumento correspondiente."],
        },
        {
          ref: "S2",
          title: "Beej's Guide to C Programming — Passing Pointers as Arguments",
          url: "https://beej.us/guide/bgc/html/split/pointers.html",
          excerpts: [
            "Si pasas un puntero a una variable, la función puede usarlo para modificar la variable original.",
          ],
        },
        {
          ref: "S3",
          title: "Lifetime — cppreference.com",
          url: "https://en.cppreference.com/w/c/language/lifetime",
          excerpts: ["Usar un puntero a un objeto cuya vida terminó es comportamiento indefinido."],
        },
      ],
      citations: [
        {
          sourceRef: "S1",
          claim: "En C los argumentos se pasan por valor: la función recibe una copia.",
          excerpt: "Cada parámetro se inicializa con una copia del valor del argumento correspondiente.",
        },
        {
          sourceRef: "S2",
          claim: "Pasando la dirección, la función puede modificar la variable original.",
          excerpt: "Si pasas un puntero a una variable, la función puede usarlo para modificar la variable original.",
        },
        {
          sourceRef: "S3",
          claim: "Devolver la dirección de una variable local deja un puntero colgante.",
          excerpt: "Usar un puntero a un objeto cuya vida terminó es comportamiento indefinido.",
        },
      ],
      questions: [
        {
          prompt: "¿Por qué `void inc(int n) { n++; }` no cambia la variable que se le pasa?",
          objective: "Explicar el paso por valor en C.",
          options: [
            "Porque falta un return",
            "Porque n es una copia del argumento",
            "Porque ++ no funciona con parámetros",
            "Sí la cambia",
          ],
          correct: 1,
          explanation: "C pasa los argumentos por valor: `n` es una copia y modificarla no afecta al original.",
        },
        {
          prompt: "Para que `void inc(int *n)` incremente la variable `x` del llamador, ¿cómo se llama?",
          objective: "Usar punteros como parámetros para modificar variables del llamador.",
          options: ["inc(x);", "inc(*x);", "inc(&x);", "inc(x++);"],
          correct: 2,
          explanation: "La función espera una dirección, así que se pasa `&x`; dentro se incrementa con `(*n)++`.",
        },
      ],
    },
  ],
  reinforcement: (objective) => ({
    title: `Repaso guiado: ${objective}`,
    contentMarkdown: `Tu respuesta mostró una confusión frecuente. Repasemos la idea con un caso distinto al de la lección.

Piensa en un puntero como una **ficha con una dirección escrita**. La ficha (\`p\`) no es la casa: es el papel que dice dónde está. Para entrar a la casa —leer o cambiar el valor— necesitas el operador \`*\`.

| Expresión | Se lee | Resultado con \`int x = 4; int *p = &x;\` |
| --- | --- | --- |
| \`p\` | «la dirección guardada en p» | algo como \`0x7ffd…\` |
| \`*p\` | «lo que hay en esa dirección» | \`4\` |
| \`&p\` | «dónde vive la ficha» | otra dirección distinta |

**Regla práctica:** si en la expresión el puntero lleva \`*\` delante, estás hablando del **valor**; si no, de la **dirección**.`,
    exercise: {
      prompt:
        'Sin ejecutar el código, predice qué imprime:\n\n```c\nint a = 3, b = 10;\nint *p = &a;\n*p = *p + b;\np = &b;\n*p = 0;\nprintf("%d %d\\n", a, b);\n```',
      hints: [
        "Sigue el valor de `p` línea a línea: ¿a quién apunta en cada momento?",
        "Después de `p = &b`, las escrituras con `*p` afectan a `b`.",
      ],
      solution:
        "Imprime `13 0`. Primero `*p` es `a`, que pasa a 3 + 10 = 13. Luego `p` apunta a `b` y `*p = 0` pone `b` en 0.",
    },
  }),
};
