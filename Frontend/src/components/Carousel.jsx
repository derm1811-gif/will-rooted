import { useEffect, useState } from 'react'
import { natureImages } from '../data/natureImages'

const Carousel = () => {
  // Guarda la imagen visible y avanza automáticamente cada cinco segundos.
  const [currentIndex, setCurrentIndex] = useState(0)
  const currentImage = natureImages[currentIndex]

  const previousImage = () => {
    setCurrentIndex((index) => (index === 0 ? natureImages.length - 1 : index - 1))
  }

  const nextImage = () => {
    setCurrentIndex((index) => (index + 1) % natureImages.length)
  }

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentIndex((index) => (index + 1) % natureImages.length)
    }, 5000)
    return () => clearInterval(interval)
  }, [])

  return (
    <section className="mx-auto w-full max-w-6xl px-4 pb-8 sm:px-6 md:pb-12">
      {/* #tailwind */}
      {/* Contenedor centrado y adaptable, con ancho máximo y espaciado responsivo. */}
      <div className="relative overflow-hidden rounded-lg bg-gray-900">
        {/* La altura cambia según la pantalla; la imagen cubre todo el contenedor. */}
        <img
          src={currentImage.image}
          alt={currentImage.title}
          className="block h-[280px] w-full object-cover opacity-80 sm:h-[360px] md:h-[440px]"
        />
        {/* Posiciona el título y la descripción encima de la imagen. */}
        <div className="absolute inset-x-[12%] bottom-6 text-center text-white [text-shadow:0_1px_4px_#000]">
          <h3 className="mb-2 text-2xl font-bold md:text-3xl">
            {currentImage.title}
          </h3>
          <p className="mb-2">{currentImage.description}</p>
          <span className="text-sm">
            Imagen {currentIndex + 1} de {natureImages.length}
          </span>
        </div>
        {/* Botones superpuestos a los lados, con estados hover y foco visibles. */}
        <button
          className="absolute left-4 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border-0 bg-black/50 text-white transition-colors hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          onClick={previousImage}
          aria-label="Imagen anterior"
          type="button"
        >
          &#10094;
        </button>
        <button
          className="absolute right-4 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border-0 bg-black/50 text-white transition-colors hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          onClick={nextImage}
          aria-label="Imagen siguiente"
          type="button"
        >
          &#10095;
        </button>
      </div>
      {/* El indicador activo se muestra verde; los demás, grises. */}
      <div className="mt-4 flex justify-center gap-2">
        {natureImages.map((image, index) => (
          <button
            key={image.id}
            className={`h-2.5 w-2.5 rounded-full border-0 p-0 transition-colors ${
              currentIndex === index
                ? 'bg-green-700'
                : 'bg-gray-400 hover:bg-gray-600'
            }`}
            onClick={() => setCurrentIndex(index)}
            aria-label={`Mostrar imagen ${index + 1}`}
            aria-current={currentIndex === index ? 'true' : undefined}
            type="button"
          />
        ))}
      </div>
    </section>
  )
}

export default Carousel
