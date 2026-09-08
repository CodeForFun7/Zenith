import React from 'react';
import { useModelStore } from '../../stores/model.store';
import { ModelCard } from './ModelCard';

export const ModelList: React.FC = () => {
  const { models, selectedModelId, selectModel, downloadModel } = useModelStore();

  return (
    <div className="flex flex-col gap-0.5">
      {models.map((model) => (
        <ModelCard
          key={model.id}
          model={model}
          isSelected={selectedModelId === model.id}
          onSelect={() => selectModel(model.id)}
          onDownload={() => downloadModel(model.id)}
        />
      ))}
    </div>
  );
};
